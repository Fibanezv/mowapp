import hashlib
import json
import math
import os
import secrets
from dataclasses import dataclass
from datetime import datetime, timedelta, timezone
from decimal import Decimal, InvalidOperation, ROUND_HALF_UP
from pathlib import Path
from typing import Literal

import httpx
import stripe
from argon2 import PasswordHasher
from argon2.exceptions import VerifyMismatchError, VerificationError
from fastapi import Depends, FastAPI, HTTPException, Request, Response
from fastapi.encoders import jsonable_encoder
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel, EmailStr, Field, field_validator, model_validator
from shapely.geometry import shape
from sqlalchemy import func, select, update, delete
from sqlalchemy.exc import IntegrityError
from sqlalchemy.orm import Session

from .db import Base, engine, session_scope
from .models import (
    Activity, AuditEvent, BillingEvent, Campaign, Customer, InventoryItem,
    LoginSession, LoginAttempt, Membership, OrderLine, PaymentRecord, Organization, Planting, Plot,
    SalesOrder, StockMovement, Task, User, WeatherCache, now,
)


def configure():
    if os.getenv('COMMERCIAL_MODE') == 'true':
        required = ['STRIPE_SECRET_KEY', 'STRIPE_WEBHOOK_SECRET', 'STRIPE_PRICE_STARTER',
                    'MAP_TILE_URL', 'MAP_ATTRIBUTION', 'OPEN_METEO_API_KEY', 'PUBLIC_BASE_URL']
        missing = [key for key in required if not os.getenv(key)]
        if (missing or os.getenv('SESSION_SECURE') != 'true'
                or not os.getenv('DATABASE_URL', '').startswith('postgresql')
                or not os.getenv('PUBLIC_BASE_URL', '').startswith('https://')):
            raise RuntimeError(f'Commercial configuration incomplete: {", ".join(missing)}; require HTTPS, secure cookies and PostgreSQL')


configure()
Base.metadata.create_all(engine)


def upgrade_local_sqlite():
    """Preserve data in local preview databases created before this delivery."""
    if engine.dialect.name != 'sqlite':
        return
    additions = {
        'activities': {'planting_id': 'VARCHAR(36)', 'quantity_unit': 'VARCHAR(20)'},
        'inventory_items': {'track_lots': 'BOOLEAN NOT NULL DEFAULT 0', 'crop_name': 'VARCHAR(120)'},
        'stock_movements': {'lot_code': 'VARCHAR(80)', 'source_activity_id': 'VARCHAR(36)',
                            'order_line_id': 'VARCHAR(36)'},
        'sales_orders': {'idempotency_key': 'VARCHAR(100)', 'request_fingerprint': 'VARCHAR(64)'},
        'order_lines': {'inventory_item_id': 'VARCHAR(36)', 'lot_code': 'VARCHAR(80)',
                        'unit': 'VARCHAR(20)'},
    }
    with engine.begin() as connection:
        for table, columns in additions.items():
            existing = {row[1] for row in connection.exec_driver_sql(f'PRAGMA table_info("{table}")')}
            for column, column_type in columns.items():
                if column not in existing:
                    connection.exec_driver_sql(f'ALTER TABLE "{table}" ADD COLUMN "{column}" {column_type}')
        connection.exec_driver_sql('CREATE INDEX IF NOT EXISTS ix_activities_planting_id ON activities (planting_id)')
        connection.exec_driver_sql('CREATE INDEX IF NOT EXISTS ix_stock_movements_lot_code ON stock_movements (lot_code)')
        connection.exec_driver_sql('CREATE INDEX IF NOT EXISTS ix_stock_movements_source_activity_id ON stock_movements (source_activity_id)')
        connection.exec_driver_sql('CREATE UNIQUE INDEX IF NOT EXISTS ix_stock_movements_order_line_id ON stock_movements (order_line_id)')
        connection.exec_driver_sql('CREATE UNIQUE INDEX IF NOT EXISTS ix_sales_orders_org_idempotency ON sales_orders (organization_id, idempotency_key)')
        connection.exec_driver_sql('''UPDATE inventory_items SET crop_name = (
            SELECT MIN(plantings.crop_name) FROM stock_movements
            JOIN activities ON activities.id = stock_movements.source_activity_id
            JOIN plantings ON plantings.id = activities.planting_id
            WHERE stock_movements.item_id = inventory_items.id
        ) WHERE crop_name IS NULL AND EXISTS (
            SELECT 1 FROM stock_movements
            JOIN activities ON activities.id = stock_movements.source_activity_id
            JOIN plantings ON plantings.id = activities.planting_id
            WHERE stock_movements.item_id = inventory_items.id
            GROUP BY stock_movements.item_id
            HAVING COUNT(DISTINCT LOWER(TRIM(plantings.crop_name))) = 1
        )''')


upgrade_local_sqlite()
app = FastAPI(title='Mowapp API', docs_url='/api/docs' if os.getenv('COMMERCIAL_MODE') != 'true' else None)
web = Path(__file__).resolve().parents[1] / 'web'
if (web / 'assets').exists():
    app.mount('/assets', StaticFiles(directory=web / 'assets'), name='assets')
ph = PasswordHasher()
dummy_hash = ph.hash('mowapp-dummy-password-only-for-timing')


@app.middleware('http')
async def security_headers(request: Request, call_next):
    if request.method in {'POST', 'PUT', 'PATCH', 'DELETE'} and request.url.path != '/api/webhooks/stripe':
        origin = request.headers.get('origin')
        allowed = os.getenv('PUBLIC_BASE_URL', 'http://127.0.0.1:8000').rstrip('/')
        if origin and origin.rstrip('/') != allowed:
            return Response('Origen no permitido', status_code=403)
    response = await call_next(request)
    response.headers['X-Content-Type-Options'] = 'nosniff'
    response.headers['X-Frame-Options'] = 'DENY'
    response.headers['Referrer-Policy'] = 'strict-origin-when-cross-origin'
    response.headers['Cache-Control'] = 'no-store' if request.url.path.startswith('/api/') else 'private, max-age=300'
    return response


def normalized_email(value: str) -> str:
    return value.strip().lower()


def exact_decimals(value: Decimal | None, places: int, total_digits: int = 14):
    if value is not None:
        try:
            exact = (value.is_finite()
                     and value == value.quantize(Decimal(1).scaleb(-places))
                     and abs(value) < Decimal(10) ** (total_digits - places))
        except InvalidOperation:
            exact = False
        if not exact:
            raise ValueError(f'La cantidad debe caber en {total_digits} dígitos con máximo {places} decimales')
    return value


class Registration(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    password: str = Field(min_length=12, max_length=128)
    organization_name: str = Field(min_length=2, max_length=120)


class Login(BaseModel):
    email: EmailStr
    password: str


class MemberInput(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    email: EmailStr
    role: Literal['manager', 'worker', 'sales', 'viewer']


class PlotInput(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    kind: Literal['parcela', 'huerto', 'plantacion'] = 'parcela'
    crop: str | None = Field(default=None, max_length=120)
    location_name: str | None = Field(default=None, max_length=120)
    centroid_lat: float | None = Field(default=None, ge=-90, le=90)
    centroid_lon: float | None = Field(default=None, ge=-180, le=180)
    polygon: dict | None = None


class CampaignInput(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    start_date: str | None = None
    end_date: str | None = None


class PlantingInput(BaseModel):
    plot_id: str
    campaign_id: str | None = None
    crop_name: str = Field(min_length=2, max_length=120)
    variety: str | None = Field(default=None, max_length=120)
    planted_at: str | None = None


class TaskInput(BaseModel):
    plot_id: str | None = None
    title: str = Field(min_length=2, max_length=160)
    due_at: str | None = None
    priority: Literal['low', 'normal', 'high'] = 'normal'


class TaskStatus(BaseModel):
    status: Literal['pending', 'in_progress', 'done']


class ActivityInput(BaseModel):
    plot_id: str
    planting_id: str | None = None
    kind: Literal['labor', 'riego', 'insumo', 'incidencia', 'cosecha']
    performed_at: str
    duration_minutes: int | None = Field(default=None, ge=0, le=1440)
    water_liters: Decimal | None = Field(default=None, ge=0)
    quantity: Decimal | None = Field(default=None, ge=0)
    quantity_unit: str | None = Field(default=None, min_length=1, max_length=20)
    notes: str | None = Field(default=None, max_length=2000)

    @field_validator('quantity_unit')
    @classmethod
    def clean_quantity_unit(cls, value):
        if value is not None and not value.strip():
            raise ValueError('Indica una unidad')
        return value.strip() if value is not None else None

    @field_validator('water_liters', 'quantity')
    @classmethod
    def two_decimals(cls, value):
        return exact_decimals(value, 2)

    @model_validator(mode='after')
    def unit_with_quantity(self):
        if (self.quantity is None) != (self.quantity_unit is None):
            raise ValueError('La cantidad y su unidad deben indicarse juntas')
        return self


class InventoryInput(BaseModel):
    name: str = Field(min_length=2, max_length=120)
    crop_name: str | None = Field(default=None, max_length=120)
    unit: str = Field(min_length=1, max_length=20)
    min_quantity: Decimal = Field(default=Decimal('0'), ge=0)
    track_lots: bool = False

    @field_validator('min_quantity')
    @classmethod
    def three_decimals(cls, value):
        return exact_decimals(value, 3)


class MovementInput(BaseModel):
    item_id: str
    delta: Decimal
    reason: str = Field(min_length=3, max_length=200)
    lot_code: str | None = Field(default=None, max_length=80)
    source_activity_id: str | None = None

    @field_validator('delta')
    @classmethod
    def nonzero(cls, value):
        if value == 0:
            raise ValueError('El movimiento debe ser distinto de cero')
        return exact_decimals(value, 3)


class CustomerInput(BaseModel):
    name: str = Field(min_length=2, max_length=160)
    email: EmailStr | None = None
    phone: str | None = Field(default=None, max_length=40)


class OrderLineInput(BaseModel):
    description: str = Field(min_length=2, max_length=200)
    quantity: Decimal = Field(gt=0)
    unit_price_cents: int = Field(ge=0)
    inventory_item_id: str | None = None
    lot_code: str | None = Field(default=None, max_length=80)

    @field_validator('quantity')
    @classmethod
    def three_decimals(cls, value):
        return exact_decimals(value, 3, 12)

    @model_validator(mode='after')
    def complete_lot(self):
        if bool(self.inventory_item_id) != bool(self.lot_code and self.lot_code.strip()):
            raise ValueError('Artículo y lote deben indicarse juntos')
        return self


class OrderInput(BaseModel):
    customer_id: str
    lines: list[OrderLineInput] = Field(min_length=1, max_length=50)


class PaymentInput(BaseModel):
    amount_cents: int = Field(gt=0)


@dataclass
class Identity:
    user: User
    organization: Organization
    role: str
    login_session: LoginSession


def identity(request: Request, db: Session = Depends(session_scope)) -> Identity:
    token = request.cookies.get('mowapp_session')
    if not token:
        raise HTTPException(401, 'Inicia sesión')
    session = db.get(LoginSession, hashlib.sha256(token.encode()).hexdigest())
    if not session or session.expires_at.replace(tzinfo=timezone.utc) < now():
        raise HTTPException(401, 'Sesión caducada')
    member = db.scalar(select(Membership).where(Membership.user_id == session.user_id,
                                                  Membership.organization_id == session.organization_id))
    if not member:
        raise HTTPException(403, 'Acceso revocado')
    user = db.get(User, session.user_id)
    organization = db.get(Organization, session.organization_id)
    if not user or not organization:
        raise HTTPException(401, 'Sesión inválida')
    if user.force_password_change and request.url.path not in {'/api/me', '/api/change-password', '/api/logout'}:
        raise HTTPException(403, 'Debes cambiar tu contraseña temporal')
    if request.method in {'POST', 'PUT', 'PATCH', 'DELETE'}:
        supplied = request.headers.get('x-csrf-token', '')
        if not secrets.compare_digest(supplied, session.csrf_token):
            raise HTTPException(403, 'Token de seguridad inválido')
        if os.getenv('COMMERCIAL_MODE') == 'true' and request.url.path not in {'/api/billing/checkout', '/api/logout'}:
            if organization.subscription_status not in {'active', 'trialing'}:
                raise HTTPException(402, 'Suscripción inactiva')
    return Identity(user, organization, member.role, session)


def require(who: Identity, roles: set[str]):
    if who.role not in roles:
        raise HTTPException(403, 'No tienes permiso para esta acción')


def belongs(db: Session, model, resource_id: str, org_id: str):
    obj = db.scalar(select(model).where(model.id == resource_id, model.organization_id == org_id))
    if not obj:
        raise HTTPException(404, 'Recurso no encontrado')
    return obj


def as_dict(obj, fields):
    values = {field: getattr(obj, field) for field in fields}
    for field, value in values.items():
        if isinstance(value, datetime) and value.tzinfo is None:
            values[field] = value.replace(tzinfo=timezone.utc)
    return jsonable_encoder(values)


def audit(db, who: Identity, action: str, resource_id: str | None):
    db.add(AuditEvent(organization_id=who.organization.id, user_id=who.user.id,
                      action=action, resource_id=resource_id))


def set_cookie(response: Response, db: Session, user: User, org: Organization):
    token = secrets.token_urlsafe(48)
    csrf = secrets.token_urlsafe(32)
    db.add(LoginSession(token_hash=hashlib.sha256(token.encode()).hexdigest(),
                        user_id=user.id, organization_id=org.id, csrf_token=csrf,
                        expires_at=now() + timedelta(days=14)))
    db.commit()
    response.set_cookie('mowapp_session', token, httponly=True,
                        secure=os.getenv('SESSION_SECURE') == 'true', samesite='lax',
                        max_age=14 * 24 * 3600, path='/')


@app.post('/api/register', status_code=201)
def register(data: Registration, response: Response, db: Session = Depends(session_scope)):
    email = normalized_email(data.email)
    if db.scalar(select(User.id).where(User.email == email)):
        raise HTTPException(409, 'El correo ya está registrado')
    user = User(name=data.name.strip(), email=email, password_hash=ph.hash(data.password))
    org = Organization(name=data.organization_name.strip())
    db.add_all([user, org])
    db.flush()
    db.add(Membership(organization_id=org.id, user_id=user.id, role='owner'))
    try:
        set_cookie(response, db, user, org)
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, 'El correo ya está registrado')
    return {'id': user.id, 'organization_id': org.id}


def attempt_key(value: str) -> str:
    return hashlib.sha256(value.encode()).hexdigest()


@app.post('/api/login')
def login(data: Login, response: Response, request: Request, db: Session = Depends(session_scope)):
    email = normalized_email(data.email)
    source = request.client.host if request.client else 'unknown'
    keys = [attempt_key('email:' + email), attempt_key('ip:' + source)]
    records = [db.get(LoginAttempt, key) for key in keys]
    if any(rec and rec.blocked_until and rec.blocked_until.replace(tzinfo=timezone.utc) > now() for rec in records):
        raise HTTPException(429, 'Demasiados intentos. Prueba más tarde')
    user = db.scalar(select(User).where(User.email == normalized_email(data.email)))
    try:
        valid = ph.verify(user.password_hash if user else dummy_hash, data.password) and user is not None
    except (VerifyMismatchError, VerificationError):
        valid = False
    if not valid:
        for key, rec in zip(keys, records):
            if not rec:
                rec = LoginAttempt(key=key, failures=0)
                db.add(rec)
            rec.failures += 1
            rec.updated_at = now()
            threshold = 5 if key == keys[0] else 20
            if rec.failures >= threshold:
                rec.blocked_until = now() + timedelta(minutes=15)
        db.commit()
        raise HTTPException(401, 'Credenciales incorrectas')
    for rec in records:
        if rec:
            db.delete(rec)
    membership = db.scalar(select(Membership).where(Membership.user_id == user.id).order_by(Membership.id))
    if not membership:
        raise HTTPException(403, 'Cuenta sin empresa')
    org = db.get(Organization, membership.organization_id)
    set_cookie(response, db, user, org)
    return {'ok': True}


@app.post('/api/logout')
def logout(response: Response, who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    db.delete(db.get(LoginSession, who.login_session.token_hash))
    db.commit()
    response.delete_cookie('mowapp_session', path='/')
    return {'ok': True}


@app.get('/api/me')
def me(who: Identity = Depends(identity)):
    return {'authenticated': True,
            'user': {'id': who.user.id, 'name': who.user.name, 'email': who.user.email,
                     'role': who.role, 'force_password_change': who.user.force_password_change},
            'organization': {'id': who.organization.id, 'name': who.organization.name},
            'csrf_token': who.login_session.csrf_token,
            'map': {'style_url': os.getenv('MAP_STYLE_URL') or (
                'https://tiles.openfreemap.org/styles/liberty'
                if os.getenv('COMMERCIAL_MODE') != 'true' and not os.getenv('MAP_TILE_URL') else None),
                    'tile_url': os.getenv('MAP_TILE_URL'),
                    'attribution': os.getenv('MAP_ATTRIBUTION')},
            'weather': {'configured': True}}


@app.get('/api/overview')
def overview(who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    org = who.organization.id
    plots = db.scalar(select(func.count()).select_from(Plot).where(Plot.organization_id == org)) or 0
    open_tasks = db.scalar(select(func.count()).select_from(Task).where(Task.organization_id == org, Task.status != 'done')) or 0
    low_stock = db.scalar(select(func.count()).select_from(InventoryItem).where(
        InventoryItem.organization_id == org, InventoryItem.quantity <= InventoryItem.min_quantity)) or 0
    sales_allowed = who.role in {'owner', 'manager', 'sales'}
    order_total = db.scalar(select(func.sum(SalesOrder.total_cents)).where(SalesOrder.organization_id == org)) if sales_allowed else None
    tasks = db.scalars(select(Task).where(Task.organization_id == org, Task.status != 'done')
                       .order_by(Task.due_at).limit(8)).all()
    alerts = []
    overdue = db.scalar(select(func.count()).select_from(Task).where(
        Task.organization_id == org, Task.status != 'done', Task.due_at < now().date().isoformat())) or 0
    if overdue:
        alerts.append({'kind': 'overdue', 'message': f'{overdue} tareas vencidas', 'target': 'tasks'})
    if low_stock and who.role in {'owner', 'manager'}:
        alerts.append({'kind': 'stock', 'message': f'{low_stock} artículos con existencias bajas', 'target': 'inventory'})
    return {'stats': {'plots': plots, 'open_tasks': open_tasks, 'low_stock': low_stock,
                      'orders_total_cents': order_total},
            'upcoming_tasks': [as_dict(t, ['id', 'plot_id', 'title', 'due_at', 'status', 'priority']) for t in tasks],
            'alerts': alerts}


def polygon_details(geojson: dict | None):
    if geojson is None:
        return None, None, None, None
    if geojson.get('type') != 'Polygon':
        raise HTTPException(422, 'Solo se admite un polígono GeoJSON')
    try:
        coordinates = geojson['coordinates']
        if len(json.dumps(geojson)) > 30000 or not coordinates or len(coordinates[0]) < 4 or len(coordinates[0]) > 501:
            raise ValueError()
        for ring in coordinates:
            if ring[0] != ring[-1] or len(ring) > 501:
                raise ValueError()
            for point in ring:
                if len(point) != 2 or not all(isinstance(n, (int, float)) and math.isfinite(n) for n in point):
                    raise ValueError()
                if not -180 <= point[0] <= 180 or not -90 <= point[1] <= 90:
                    raise ValueError()
        geometry = shape(geojson)
        if not geometry.is_valid or geometry.is_empty or geometry.area <= 0:
            raise ValueError()
        mean_lat = geometry.centroid.y
        scale_x = 111320 * math.cos(math.radians(mean_lat))
        scale_y = 110574
        def area_ring(ring):
            pts = list(ring.coords)
            return abs(sum((a[0] * scale_x) * (b[1] * scale_y) -
                           (b[0] * scale_x) * (a[1] * scale_y)
                           for a, b in zip(pts, pts[1:])) / 2)
        area_m2 = area_ring(geometry.exterior) - sum(area_ring(r) for r in geometry.interiors)
        if area_m2 < 1 or area_m2 > 100_000_000:
            raise ValueError()
        return json.dumps(geojson, separators=(',', ':')), round(area_m2 / 10000, 4), round(mean_lat, 6), round(geometry.centroid.x, 6)
    except (KeyError, TypeError, ValueError, IndexError):
        raise HTTPException(422, 'Geometría inválida o fuera de límites')


def plot_out(plot: Plot):
    result = as_dict(plot, ['id', 'name', 'kind', 'crop', 'location_name', 'area_ha',
                            'centroid_lat', 'centroid_lon', 'created_at'])
    result['polygon'] = json.loads(plot.polygon_json) if plot.polygon_json else None
    return result


@app.get('/api/plots')
def list_plots(who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    return [plot_out(p) for p in db.scalars(select(Plot).where(Plot.organization_id == who.organization.id).order_by(Plot.name)).all()]


@app.post('/api/plots', status_code=201)
def create_plot(data: PlotInput, who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    require(who, {'owner', 'manager'})
    polygon, area, lat, lon = polygon_details(data.polygon)
    plot = Plot(organization_id=who.organization.id, name=data.name.strip(), kind=data.kind,
                crop=data.crop, location_name=data.location_name, polygon_json=polygon,
                area_ha=area, centroid_lat=lat if lat is not None else data.centroid_lat,
                centroid_lon=lon if lon is not None else data.centroid_lon)
    db.add(plot)
    db.flush()
    audit(db, who, 'plot.create', plot.id)
    db.commit()
    return plot_out(plot)


@app.get('/api/plots/{plot_id}')
def get_plot(plot_id: str, who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    return plot_out(belongs(db, Plot, plot_id, who.organization.id))


@app.get('/api/campaigns')
def campaigns(who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    return [as_dict(x, ['id', 'name', 'start_date', 'end_date']) for x in db.scalars(
        select(Campaign).where(Campaign.organization_id == who.organization.id).order_by(Campaign.name)).all()]


@app.post('/api/campaigns', status_code=201)
def create_campaign(data: CampaignInput, who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    require(who, {'owner', 'manager'})
    item = Campaign(organization_id=who.organization.id, **data.model_dump())
    db.add(item)
    db.flush()
    audit(db, who, 'campaign.create', item.id)
    db.commit()
    return as_dict(item, ['id', 'name', 'start_date', 'end_date'])


@app.get('/api/plantings')
def plantings(who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    return [as_dict(x, ['id', 'plot_id', 'campaign_id', 'crop_name', 'variety', 'planted_at', 'status']) for x in db.scalars(
        select(Planting).where(Planting.organization_id == who.organization.id)).all()]


@app.post('/api/plantings', status_code=201)
def create_planting(data: PlantingInput, who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    require(who, {'owner', 'manager'})
    belongs(db, Plot, data.plot_id, who.organization.id)
    if data.campaign_id:
        belongs(db, Campaign, data.campaign_id, who.organization.id)
    item = Planting(organization_id=who.organization.id, **data.model_dump())
    db.add(item)
    db.flush()
    audit(db, who, 'planting.create', item.id)
    db.commit()
    return as_dict(item, ['id', 'plot_id', 'campaign_id', 'crop_name', 'variety', 'planted_at', 'status'])


@app.get('/api/tasks')
def tasks(who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    return [as_dict(x, ['id', 'plot_id', 'title', 'due_at', 'status', 'priority']) for x in db.scalars(
        select(Task).where(Task.organization_id == who.organization.id).order_by(Task.due_at)).all()]


@app.post('/api/tasks', status_code=201)
def create_task(data: TaskInput, who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    require(who, {'owner', 'manager'})
    if data.plot_id:
        belongs(db, Plot, data.plot_id, who.organization.id)
    item = Task(organization_id=who.organization.id, created_by=who.user.id, **data.model_dump())
    db.add(item)
    db.flush()
    audit(db, who, 'task.create', item.id)
    db.commit()
    return as_dict(item, ['id', 'plot_id', 'title', 'due_at', 'status', 'priority'])


@app.patch('/api/tasks/{task_id}')
def change_task(task_id: str, data: TaskStatus, who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    require(who, {'owner', 'manager', 'worker'})
    item = belongs(db, Task, task_id, who.organization.id)
    item.status = data.status
    audit(db, who, 'task.status', item.id)
    db.commit()
    return as_dict(item, ['id', 'plot_id', 'title', 'due_at', 'status', 'priority'])


@app.get('/api/activities')
def activities(plot_id: str | None = None, planting_id: str | None = None,
               who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    query = select(Activity).where(Activity.organization_id == who.organization.id)
    if plot_id:
        belongs(db, Plot, plot_id, who.organization.id)
        query = query.where(Activity.plot_id == plot_id)
    if planting_id:
        belongs(db, Planting, planting_id, who.organization.id)
        query = query.where(Activity.planting_id == planting_id)
    return [as_dict(x, ['id', 'plot_id', 'planting_id', 'kind', 'performed_at', 'duration_minutes',
                        'water_liters', 'quantity', 'quantity_unit', 'notes', 'created_by']) for x in db.scalars(
        query.order_by(Activity.performed_at.desc()).limit(200)).all()]


@app.post('/api/activities', status_code=201)
def create_activity(data: ActivityInput, who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    require(who, {'owner', 'manager', 'worker'})
    belongs(db, Plot, data.plot_id, who.organization.id)
    if data.planting_id:
        planting = belongs(db, Planting, data.planting_id, who.organization.id)
        if planting.plot_id != data.plot_id:
            raise HTTPException(422, 'El cultivo no pertenece a la parcela')
    elif db.scalar(select(Planting.id).where(Planting.organization_id == who.organization.id,
                                            Planting.plot_id == data.plot_id, Planting.status == 'active')):
        raise HTTPException(422, 'Selecciona un cultivo activo para esta actividad')
    item = Activity(organization_id=who.organization.id, created_by=who.user.id, **data.model_dump())
    db.add(item)
    db.flush()
    audit(db, who, 'activity.create', item.id)
    db.commit()
    return as_dict(item, ['id', 'plot_id', 'planting_id', 'kind', 'performed_at', 'duration_minutes',
                          'water_liters', 'quantity', 'quantity_unit', 'notes', 'created_by'])


@app.get('/api/inventory')
def inventory(who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    return [as_dict(x, ['id', 'name', 'crop_name', 'unit', 'quantity', 'min_quantity', 'track_lots']) for x in db.scalars(
        select(InventoryItem).where(InventoryItem.organization_id == who.organization.id).order_by(InventoryItem.name)).all()]


@app.post('/api/inventory', status_code=201)
def create_item(data: InventoryInput, who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    require(who, {'owner', 'manager'})
    item = InventoryItem(organization_id=who.organization.id, **data.model_dump())
    db.add(item)
    try:
        db.flush()
        audit(db, who, 'inventory.create', item.id)
        db.commit()
    except IntegrityError:
        db.rollback()
        raise HTTPException(409, 'Artículo ya existente')
    return as_dict(item, ['id', 'name', 'crop_name', 'unit', 'quantity', 'min_quantity', 'track_lots'])


@app.get('/api/inventory/lots')
def inventory_lots(item_id: str, who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    item = belongs(db, InventoryItem, item_id, who.organization.id)
    if not item.track_lots:
        return []
    movements = db.scalars(select(StockMovement).where(
        StockMovement.organization_id == who.organization.id,
        StockMovement.item_id == item.id,
        StockMovement.lot_code.is_not(None)).order_by(StockMovement.created_at)).all()
    lots = {}
    for movement in movements:
        lot = lots.setdefault(movement.lot_code, {'lot_code': movement.lot_code,
                                                  'quantity': Decimal('0'), 'source_activity_id': None})
        lot['quantity'] += Decimal(movement.delta)
        if movement.source_activity_id:
            lot['source_activity_id'] = movement.source_activity_id
    return [jsonable_encoder(lot) for lot in lots.values() if lot['quantity'] > 0]


@app.post('/api/inventory/movements', status_code=201)
def move_stock(data: MovementInput, who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    require(who, {'owner', 'manager'})
    item = belongs(db, InventoryItem, data.item_id, who.organization.id)
    # Lock the balance row before checking totals and lot movements.
    if engine.dialect.name in {'postgresql', 'mysql'}:
        item = db.scalar(select(InventoryItem).where(InventoryItem.id == item.id)
                         .with_for_update().execution_options(populate_existing=True))
    lot_code = data.lot_code.strip().upper() if data.lot_code else None
    if item.track_lots and not lot_code:
        raise HTTPException(422, 'Indica el lote de este artículo')
    if not item.track_lots and (lot_code or data.source_activity_id):
        raise HTTPException(422, 'Este artículo no tiene seguimiento por lotes')
    if Decimal(item.quantity) + data.delta < 0:
        raise HTTPException(409, 'Existencias insuficientes')
    if item.track_lots:
        current_lot = db.scalar(select(func.sum(StockMovement.delta)).where(
            StockMovement.organization_id == who.organization.id,
            StockMovement.item_id == item.id, StockMovement.lot_code == lot_code)) or Decimal('0')
        if Decimal(current_lot) + data.delta < 0:
            raise HTTPException(409, 'Existencias insuficientes en el lote')
    if item.track_lots and data.delta > 0:
        existing_sources = set(db.scalars(select(StockMovement.source_activity_id).where(
            StockMovement.organization_id == who.organization.id,
            StockMovement.item_id == item.id, StockMovement.lot_code == lot_code,
            StockMovement.delta > 0)).all())
        if existing_sources and existing_sources != {data.source_activity_id}:
            raise HTTPException(409, 'El lote ya tiene otro origen')
    if data.source_activity_id:
        if data.delta <= 0:
            raise HTTPException(422, 'La cosecha sólo puede vincularse a una entrada')
        source = belongs(db, Activity, data.source_activity_id, who.organization.id)
        if engine.dialect.name in {'postgresql', 'mysql'}:
            source = db.scalar(select(Activity).where(
                Activity.id == source.id, Activity.organization_id == who.organization.id)
                .with_for_update().execution_options(populate_existing=True))
        if source.kind != 'cosecha' or source.quantity is None or source.quantity_unit != item.unit:
            raise HTTPException(422, 'La cosecha y la unidad no coinciden con el artículo')
        source_planting = belongs(db, Planting, source.planting_id, who.organization.id) if source.planting_id else None
        if (not source_planting or not item.crop_name
                or source_planting.crop_name.strip().casefold() != item.crop_name.strip().casefold()):
            raise HTTPException(422, 'El cultivo cosechado no coincide con el artículo')
        previous = db.scalar(select(func.sum(StockMovement.delta)).where(
            StockMovement.organization_id == who.organization.id,
            StockMovement.source_activity_id == source.id)) or Decimal('0')
        if Decimal(previous) + data.delta > Decimal(source.quantity):
            raise HTTPException(409, 'La entrada supera la cantidad cosechada')
    item.quantity = Decimal(item.quantity) + data.delta
    movement = StockMovement(organization_id=who.organization.id, item_id=item.id,
                             delta=data.delta, reason=data.reason, lot_code=lot_code,
                             source_activity_id=data.source_activity_id, created_by=who.user.id)
    db.add(movement)
    db.flush()
    audit(db, who, 'inventory.move', movement.id)
    db.commit()
    return as_dict(item, ['id', 'name', 'crop_name', 'unit', 'quantity', 'min_quantity', 'track_lots'])


@app.get('/api/inventory/{item_id}/movements')
def stock_history(item_id: str, who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    belongs(db, InventoryItem, item_id, who.organization.id)
    movements = db.scalars(
        select(StockMovement).where(StockMovement.organization_id == who.organization.id,
                                    StockMovement.item_id == item_id).order_by(StockMovement.created_at.desc())).all()
    line_ids = [x.order_line_id for x in movements if x.order_line_id]
    order_ids = dict(db.execute(select(OrderLine.id, OrderLine.order_id).join(
        SalesOrder, SalesOrder.id == OrderLine.order_id).where(
            OrderLine.id.in_(line_ids), SalesOrder.organization_id == who.organization.id)).all()) if line_ids else {}
    return [{**as_dict(x, ['id', 'delta', 'reason', 'lot_code', 'source_activity_id', 'order_line_id',
                           'created_by', 'created_at']), 'order_id': order_ids.get(x.order_line_id)}
            for x in movements]


@app.get('/api/customers')
def customers(who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    require(who, {'owner', 'manager', 'sales'})
    return [as_dict(x, ['id', 'name', 'email', 'phone']) for x in db.scalars(
        select(Customer).where(Customer.organization_id == who.organization.id).order_by(Customer.name)).all()]


@app.post('/api/customers', status_code=201)
def create_customer(data: CustomerInput, who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    require(who, {'owner', 'manager', 'sales'})
    item = Customer(organization_id=who.organization.id, **data.model_dump())
    db.add(item)
    db.flush()
    audit(db, who, 'customer.create', item.id)
    db.commit()
    return as_dict(item, ['id', 'name', 'email', 'phone'])


@app.get('/api/orders')
def orders(who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    require(who, {'owner', 'manager', 'sales'})
    return [as_dict(x, ['id', 'customer_id', 'status', 'total_cents', 'paid_cents', 'currency', 'created_at'])
            for x in db.scalars(select(SalesOrder).where(SalesOrder.organization_id == who.organization.id)
                                .order_by(SalesOrder.created_at.desc())).all()]


@app.post('/api/orders', status_code=201)
def create_order(data: OrderInput, request: Request,
                 who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    require(who, {'owner', 'manager', 'sales'})
    belongs(db, Customer, data.customer_id, who.organization.id)
    key = request.headers.get('idempotency-key', '')
    if (key and not 12 <= len(key) <= 100) or (any(line.inventory_item_id for line in data.lines) and not key):
        raise HTTPException(400, 'Indica una clave de operación única para el pedido con almacén')
    normalized_lines = []
    for line in data.lines:
        values = line.model_dump(mode='json')
        values['lot_code'] = line.lot_code.strip().upper() if line.lot_code else None
        normalized_lines.append(values)
    fingerprint = hashlib.sha256(json.dumps({'customer_id': data.customer_id, 'lines': normalized_lines},
                                             ensure_ascii=False, sort_keys=True).encode()).hexdigest()

    def replay():
        if not key:
            return None
        previous = db.scalar(select(SalesOrder).where(SalesOrder.organization_id == who.organization.id,
                                                      SalesOrder.idempotency_key == key))
        if previous and previous.request_fingerprint != fingerprint:
            raise HTTPException(409, 'La clave de operación ya se usó con otro pedido')
        return previous

    previous = replay()
    if previous:
        return as_dict(previous, ['id', 'customer_id', 'status', 'total_cents', 'paid_cents', 'currency', 'created_at'])

    total = sum(int((line.quantity * line.unit_price_cents).quantize(Decimal('1'), rounding=ROUND_HALF_UP))
                for line in data.lines)
    if total > 2_000_000_000:
        raise HTTPException(422, 'Importe fuera de límites')

    demand: dict[tuple[str, str], Decimal] = {}
    linked_items: dict[str, InventoryItem] = {}
    for line, values in zip(data.lines, normalized_lines):
        if not line.inventory_item_id:
            continue
        item = linked_items.get(line.inventory_item_id)
        if item is None:
            item = belongs(db, InventoryItem, line.inventory_item_id, who.organization.id)
            linked_items[item.id] = item
        if not item.track_lots:
            raise HTTPException(422, 'El artículo del pedido debe tener control por lotes')
        lot = values['lot_code']
        demand[(item.id, lot)] = demand.get((item.id, lot), Decimal('0')) + line.quantity

    if engine.dialect.name in {'postgresql', 'mysql'}:
        for item_id in sorted(linked_items):
            linked_items[item_id] = db.scalar(select(InventoryItem).where(
                InventoryItem.id == item_id, InventoryItem.organization_id == who.organization.id)
                .with_for_update().execution_options(populate_existing=True))
    previous = replay()
    if previous:
        return as_dict(previous, ['id', 'customer_id', 'status', 'total_cents', 'paid_cents', 'currency', 'created_at'])
    for item_id in sorted(linked_items):
        item = linked_items[item_id]
        needed = sum((quantity for (i, _), quantity in demand.items() if i == item_id), Decimal('0'))
        if Decimal(item.quantity) < needed:
            raise HTTPException(409, 'Existencias insuficientes para el pedido')
    for (item_id, lot), needed in sorted(demand.items()):
        available = db.scalar(select(func.sum(StockMovement.delta)).where(
            StockMovement.organization_id == who.organization.id,
            StockMovement.item_id == item_id, StockMovement.lot_code == lot)) or Decimal('0')
        if Decimal(available) < needed:
            raise HTTPException(409, 'Existencias insuficientes en el lote del pedido')

    try:
        item = SalesOrder(organization_id=who.organization.id, customer_id=data.customer_id,
                          total_cents=int(total), status='open',
                          idempotency_key=key or None, request_fingerprint=fingerprint if key else None)
        db.add(item)
        db.flush()
        for line, values in zip(data.lines, normalized_lines):
            stock = linked_items.get(line.inventory_item_id) if line.inventory_item_id else None
            order_line = OrderLine(order_id=item.id, description=line.description,
                                   quantity=line.quantity, unit_price_cents=line.unit_price_cents,
                                   inventory_item_id=stock.id if stock else None,
                                   lot_code=values['lot_code'] if stock else None,
                                   unit=stock.unit if stock else None)
            db.add(order_line)
            db.flush()
            if stock:
                stock.quantity = Decimal(stock.quantity) - line.quantity
                movement = StockMovement(organization_id=who.organization.id, item_id=stock.id,
                                         delta=-line.quantity, reason=f'Pedido #{item.id[:8]}',
                                         lot_code=values['lot_code'], order_line_id=order_line.id,
                                         created_by=who.user.id)
                db.add(movement)
                db.flush()
                audit(db, who, 'inventory.order_dispatched', movement.id)
        audit(db, who, 'order.create', item.id)
        db.commit()
    except IntegrityError:
        db.rollback()
        previous = replay()
        if not previous:
            raise
        return as_dict(previous, ['id', 'customer_id', 'status', 'total_cents', 'paid_cents', 'currency', 'created_at'])
    return as_dict(item, ['id', 'customer_id', 'status', 'total_cents', 'paid_cents', 'currency', 'created_at'])


@app.get('/api/orders/{order_id}/lines')
def order_lines(order_id: str, who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    require(who, {'owner', 'manager', 'sales'})
    belongs(db, SalesOrder, order_id, who.organization.id)
    return [as_dict(line, ['id', 'description', 'quantity', 'unit_price_cents',
                           'inventory_item_id', 'lot_code', 'unit']) for line in db.scalars(
        select(OrderLine).where(OrderLine.order_id == order_id).order_by(OrderLine.id)).all()]


@app.post('/api/orders/{order_id}/payments')
def record_payment(order_id: str, data: PaymentInput, request: Request,
                   who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    require(who, {'owner', 'manager', 'sales'})
    key = request.headers.get('idempotency-key', '')
    if not 12 <= len(key) <= 100:
        raise HTTPException(400, 'Falta una clave de operación única')
    existing = db.scalar(select(PaymentRecord).where(PaymentRecord.organization_id == who.organization.id,
                                                      PaymentRecord.order_id == order_id,
                                                      PaymentRecord.idempotency_key == key))
    if existing:
        if existing.amount_cents != data.amount_cents:
            raise HTTPException(409, 'La clave de operación ya se usó con otro importe')
        item = belongs(db, SalesOrder, order_id, who.organization.id)
        return as_dict(item, ['id', 'customer_id', 'status', 'total_cents', 'paid_cents', 'currency', 'created_at'])
    item = belongs(db, SalesOrder, order_id, who.organization.id)
    changed = db.execute(update(SalesOrder).where(
        SalesOrder.id == item.id, SalesOrder.organization_id == who.organization.id,
        SalesOrder.paid_cents + data.amount_cents <= SalesOrder.total_cents
    ).values(paid_cents=SalesOrder.paid_cents + data.amount_cents))
    if changed.rowcount != 1:
        db.rollback()
        raise HTTPException(409, 'Cobro superior al saldo')
    db.expire(item)
    item.status = 'paid' if item.paid_cents == item.total_cents else 'partial'
    db.add(PaymentRecord(organization_id=who.organization.id, order_id=item.id,
                         amount_cents=data.amount_cents, idempotency_key=key, created_by=who.user.id))
    audit(db, who, 'order.payment_recorded', item.id)
    try:
        db.commit()
    except IntegrityError:
        db.rollback()
        existing = db.scalar(select(PaymentRecord).where(PaymentRecord.organization_id == who.organization.id,
                                                          PaymentRecord.order_id == order_id,
                                                          PaymentRecord.idempotency_key == key))
        if not existing:
            raise
        if existing.amount_cents != data.amount_cents:
            raise HTTPException(409, 'La clave de operación ya se usó con otro importe')
        item = belongs(db, SalesOrder, order_id, who.organization.id)
    return as_dict(item, ['id', 'customer_id', 'status', 'total_cents', 'paid_cents', 'currency', 'created_at'])


@app.get('/api/orders/{order_id}/payments')
def payment_history(order_id: str, who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    require(who, {'owner', 'manager', 'sales'})
    belongs(db, SalesOrder, order_id, who.organization.id)
    return [as_dict(x, ['id', 'amount_cents', 'created_by', 'created_at']) for x in db.scalars(
        select(PaymentRecord).where(PaymentRecord.organization_id == who.organization.id,
                                    PaymentRecord.order_id == order_id).order_by(PaymentRecord.created_at)).all()]


@app.get('/api/plan')
def plan(who: Identity = Depends(identity)):
    require(who, {'owner'})
    return {'plan': who.organization.plan, 'subscription_status': who.organization.subscription_status,
            'billing_configured': bool(os.getenv('STRIPE_SECRET_KEY') and os.getenv('STRIPE_PRICE_STARTER'))}


@app.post('/api/billing/checkout')
def checkout(who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    require(who, {'owner'})
    if who.organization.subscription_status in {'active', 'trialing'}:
        raise HTTPException(409, 'Ya hay una suscripción activa')
    if not os.getenv('STRIPE_SECRET_KEY') or not os.getenv('STRIPE_PRICE_STARTER'):
        raise HTTPException(503, 'Facturación aún no configurada')
    stripe.api_key = os.environ['STRIPE_SECRET_KEY']
    base = os.getenv('PUBLIC_BASE_URL', '').rstrip('/')
    try:
        session = stripe.checkout.Session.create(
            mode='subscription', line_items=[{'price': os.environ['STRIPE_PRICE_STARTER'], 'quantity': 1}],
            customer=who.organization.stripe_customer_id or None,
            customer_email=None if who.organization.stripe_customer_id else who.user.email,
            client_reference_id=who.organization.id,
            subscription_data={'metadata': {'organization_id': who.organization.id}},
            success_url=base + '/?billing=return', cancel_url=base + '/?billing=cancel',
            idempotency_key=f'checkout-{who.organization.id}-{secrets.token_hex(16)}',
        )
    except stripe.error.StripeError:
        raise HTTPException(502, 'No se pudo iniciar el pago')
    return {'url': session.url}


@app.post('/api/webhooks/stripe')
async def stripe_webhook(request: Request, db: Session = Depends(session_scope)):
    secret = os.getenv('STRIPE_WEBHOOK_SECRET')
    if not secret:
        raise HTTPException(503, 'Webhook no configurado')
    body = await request.body()
    try:
        event = stripe.Webhook.construct_event(body, request.headers.get('stripe-signature', ''), secret)
    except (ValueError, stripe.error.SignatureVerificationError):
        raise HTTPException(400, 'Firma inválida')
    event_id = event['id']
    if db.get(BillingEvent, event_id):
        return {'received': True}
    data = event['data']['object']
    kind = event['type']
    org = None
    subscription_id = None
    if kind == 'checkout.session.completed':
        org = db.get(Organization, data.get('client_reference_id'))
        if org:
            if org.stripe_customer_id and org.stripe_customer_id != data.get('customer'):
                raise HTTPException(409, 'Cliente de facturación incompatible')
            if org.stripe_subscription_id and org.stripe_subscription_id != data.get('subscription') and org.subscription_status in {'active', 'trialing'}:
                raise HTTPException(409, 'Suscripción activa incompatible')
            org.stripe_customer_id = data.get('customer')
            subscription_id = data.get('subscription')
    elif kind in {'customer.subscription.created', 'customer.subscription.updated', 'customer.subscription.deleted'}:
        org_id = (data.get('metadata') or {}).get('organization_id')
        if org_id:
            org = db.get(Organization, org_id)
        if not org and data.get('customer'):
            org = db.scalar(select(Organization).where(Organization.stripe_customer_id == data['customer']))
        if org:
            if org.stripe_customer_id and data.get('customer') and org.stripe_customer_id != data['customer']:
                raise HTTPException(409, 'Cliente de facturación incompatible')
            subscription_id = data.get('id')
            if org.stripe_subscription_id and org.stripe_subscription_id != subscription_id:
                subscription_id = None  # Evento de una suscripción anterior.
    if org and subscription_id:
        stripe.api_key = os.getenv('STRIPE_SECRET_KEY', '')
        if not stripe.api_key:
            raise HTTPException(503, 'Facturación no configurada')
        try:
            current = stripe.Subscription.retrieve(subscription_id)
        except stripe.error.StripeError:
            raise HTTPException(503, 'No se pudo verificar el estado de la suscripción')
        if current.get('customer') != org.stripe_customer_id and org.stripe_customer_id is not None:
            raise HTTPException(409, 'Cliente de facturación incompatible')
        org.stripe_customer_id = current.get('customer')
        org.stripe_subscription_id = subscription_id
        org.subscription_status = current.get('status', 'pending')
        org.plan = 'starter'
    db.add(BillingEvent(id=event_id, kind=kind))
    db.commit()
    return {'received': True}


@app.get('/api/weather')
def weather(plot_id: str, who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    plot = belongs(db, Plot, plot_id, who.organization.id)
    key = os.getenv('OPEN_METEO_API_KEY')
    if plot.centroid_lat is None or plot.centroid_lon is None:
        raise HTTPException(422, 'La parcela no tiene ubicación')
    cached = db.get(WeatherCache, plot.id)
    if cached and cached.fetched_at.replace(tzinfo=timezone.utc) > now() - timedelta(minutes=30):
        return json.loads(cached.payload_json)
    try:
        params = {
            'latitude': float(plot.centroid_lat), 'longitude': float(plot.centroid_lon),
            'current': 'temperature_2m,precipitation,wind_speed_10m',
            'hourly': 'precipitation_probability', 'forecast_days': 1,
        }
        if key:
            params['apikey'] = key
        endpoint = ('https://customer-api.open-meteo.com/v1/forecast' if key
                    else 'https://api.open-meteo.com/v1/forecast')
        result = httpx.get(endpoint, params=params, timeout=8)
        result.raise_for_status()
        raw = result.json()
        current = raw['current']
        hourly = raw.get('hourly', {})
        current_hour = (current.get('time') or '')[:13]
        probability = next((value for time_value, value in zip(
            hourly.get('time', []), hourly.get('precipitation_probability', []))
            if str(time_value)[:13] == current_hour), None)
        payload = {'plot_id': plot.id, 'location_name': plot.location_name or plot.name,
                   'temperature_c': current.get('temperature_2m'),
                   'precipitation_mm': current.get('precipitation'),
                   'wind_kmh': current.get('wind_speed_10m'),
                   'precipitation_probability': probability,
                   'source': 'Open-Meteo', 'observed_at': (
                       current.get('time') + 'Z' if current.get('time') else None),
                   'fetched_at': now().isoformat(), 'stale': False}
    except (httpx.HTTPError, KeyError, ValueError, TypeError):
        if cached:
            old = json.loads(cached.payload_json)
            old['stale'] = True
            return old
        raise HTTPException(503, 'La previsión no está disponible')
    if cached:
        cached.payload_json = json.dumps(payload)
        cached.fetched_at = now()
    else:
        db.add(WeatherCache(plot_id=plot.id, payload_json=json.dumps(payload)))
    db.commit()
    return payload


@app.get('/api/export')
def export_data(who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    require(who, {'owner'})
    org = who.organization.id
    result = {'organization': {'id': org, 'name': who.organization.name},
              'plots': [plot_out(x) for x in db.scalars(select(Plot).where(Plot.organization_id == org)).all()],
              'campaigns': campaigns(who, db), 'plantings': plantings(who, db),
              'tasks': tasks(who, db),
              'activities': [as_dict(x, ['id', 'plot_id', 'planting_id', 'kind', 'performed_at',
                                         'duration_minutes', 'water_liters', 'quantity', 'quantity_unit',
                                         'notes', 'created_by'])
                             for x in db.scalars(select(Activity).where(Activity.organization_id == org)).all()],
              'inventory': inventory(who, db), 'customers': customers(who, db),
              'orders': orders(who, db),
              'stock_movements': [as_dict(x, ['id', 'item_id', 'delta', 'reason', 'lot_code', 'source_activity_id',
                                             'order_line_id',
                                             'created_by', 'created_at'])
                                  for x in db.scalars(select(StockMovement).where(StockMovement.organization_id == org)).all()],
              'order_lines': [as_dict(line, ['id', 'order_id', 'description', 'quantity', 'unit_price_cents',
                                             'inventory_item_id', 'lot_code', 'unit'])
                              for line in db.scalars(select(OrderLine).join(SalesOrder, OrderLine.order_id == SalesOrder.id)
                                                     .where(SalesOrder.organization_id == org)).all()],
              'payments': [as_dict(x, ['id', 'order_id', 'amount_cents', 'created_by', 'created_at'])
                           for x in db.scalars(select(PaymentRecord).where(PaymentRecord.organization_id == org)).all()]}
    return result


@app.get('/api/admin/members')
def members(who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    require(who, {'owner'})
    rows = db.execute(select(Membership, User).join(User, Membership.user_id == User.id)
                      .where(Membership.organization_id == who.organization.id)).all()
    return [{'id': user.id, 'name': user.name, 'email': user.email, 'role': member.role} for member, user in rows]


@app.post('/api/admin/members', status_code=201)
def create_member(data: MemberInput, who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    require(who, {'owner'})
    email = normalized_email(data.email)
    user = db.scalar(select(User).where(User.email == email))
    if user:
        raise HTTPException(409, 'El usuario ya existe; la invitación a cuentas existentes aún no está disponible')
    password = secrets.token_urlsafe(18)
    user = User(name=data.name.strip(), email=email, password_hash=ph.hash(password), force_password_change=True)
    db.add(user)
    db.flush()
    db.add(Membership(organization_id=who.organization.id, user_id=user.id, role=data.role))
    audit(db, who, 'member.create', user.id)
    db.commit()
    return {'id': user.id, 'temporary_password': password, 'delivery': 'Mostrar una sola vez y compartir por canal seguro'}


class PasswordChange(BaseModel):
    current_password: str
    new_password: str = Field(min_length=12, max_length=128)


@app.post('/api/change-password')
def change_password(data: PasswordChange, response: Response,
                    who: Identity = Depends(identity), db: Session = Depends(session_scope)):
    try:
        if not ph.verify(who.user.password_hash, data.current_password):
            raise ValueError()
    except (VerifyMismatchError, VerificationError, ValueError):
        raise HTTPException(401, 'Contraseña actual incorrecta')
    user = db.get(User, who.user.id)
    user.password_hash = ph.hash(data.new_password)
    user.force_password_change = False
    db.execute(delete(LoginSession).where(LoginSession.user_id == user.id))
    audit(db, who, 'user.password_changed', user.id)
    db.commit()
    response.delete_cookie('mowapp_session', path='/')
    return {'ok': True}


@app.get('/api/health')
def health(db: Session = Depends(session_scope)):
    db.execute(select(1)).first()
    return {'status': 'ok'}


@app.get('/')
def index():
    path = web / 'index.html'
    if not path.exists():
        raise HTTPException(503, 'Frontend en construcción')
    return FileResponse(path)
