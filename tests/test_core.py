import os
from pathlib import Path
from uuid import uuid4

db_file = Path(__file__).resolve().parents[1] / 'data' / f'mowapp-test-{uuid4()}.db'
db_file.parent.mkdir(parents=True, exist_ok=True)
os.environ['DATABASE_URL'] = f'sqlite:///{db_file.as_posix()}'
os.environ['PUBLIC_BASE_URL'] = 'http://testserver'

from fastapi.testclient import TestClient
from app.main import app


def register(client, index):
    result = client.post('/api/register', json={
        'name': f'Persona {index}', 'email': f'persona{index}@example.com',
        'password': 'una-clave-segura-123', 'organization_name': f'Empresa {index}',
    })
    assert result.status_code == 201, result.text
    csrf = client.get('/api/me').json()['csrf_token']
    return {'X-CSRF-Token': csrf}


def polygon():
    return {'type': 'Polygon', 'coordinates': [[[-4.0, 40.0], [-3.99, 40.0],
                                                [-3.99, 40.01], [-4.0, 40.01], [-4.0, 40.0]]]}


def test_tenant_isolation_and_real_flow():
    a, b = TestClient(app), TestClient(app)
    ha, hb = register(a, 1), register(b, 2)
    plot = a.post('/api/plots', headers=ha, json={'name': 'Huerto norte', 'kind': 'huerto',
                                                   'crop': 'Tomate', 'polygon': polygon()})
    assert plot.status_code == 201, plot.text
    plot_id = plot.json()['id']
    assert plot.json()['area_ha'] > 0
    assert a.get(f'/api/plots/{plot_id}').status_code == 200
    assert b.get(f'/api/plots/{plot_id}').status_code == 404
    assert b.post('/api/tasks', headers=hb, json={'title': 'Robar tarea', 'plot_id': plot_id}).status_code == 404
    assert b.post('/api/activities', headers=hb, json={'kind': 'riego', 'plot_id': plot_id,
                                                         'performed_at': '2026-10-23', 'water_liters': 100}).status_code == 404
    task = a.post('/api/tasks', headers=ha, json={'title': 'Regar', 'plot_id': plot_id,
                                                  'due_at': '2026-10-24'}).json()
    assert a.patch(f"/api/tasks/{task['id']}", headers=ha, json={'status': 'done'}).status_code == 200
    assert a.get('/api/overview').json()['stats']['open_tasks'] == 0
    late = a.post('/api/tasks', headers=ha, json={'title': 'Labor vencida', 'plot_id': plot_id,
                                                  'due_at': '2020-01-01'}).json()
    assert any(alert['kind'] == 'overdue' and alert['target'] == 'tasks'
               for alert in a.get('/api/overview').json()['alerts'])
    assert a.patch(f"/api/tasks/{late['id']}", headers=ha, json={'status': 'done'}).status_code == 200
    item = a.post('/api/inventory', headers=ha, json={'name': 'Semillas', 'unit': 'kg', 'min_quantity': 2}).json()
    item_id = item['id']
    assert a.post('/api/inventory/movements', headers=ha,
                  json={'item_id': item_id, 'delta': 10, 'reason': 'Compra'}).status_code == 201
    assert a.post('/api/inventory/movements', headers=ha,
                  json={'item_id': item_id, 'delta': -3, 'reason': 'Siembra'}).json()['quantity'] == 7
    assert a.post('/api/inventory/movements', headers=ha,
                  json={'item_id': item_id, 'delta': -8, 'reason': 'Exceso'}).status_code == 409
    assert b.post('/api/inventory/movements', headers=hb,
                  json={'item_id': item_id, 'delta': 1, 'reason': 'Intrusión'}).status_code == 404
    customer = a.post('/api/customers', headers=ha, json={'name': 'Tienda verde'}).json()
    assert b.post('/api/orders', headers=hb, json={'customer_id': customer['id'],
               'lines': [{'description': 'Tomates', 'quantity': 2, 'unit_price_cents': 500}]}).status_code == 404
    order = a.post('/api/orders', headers=ha, json={'customer_id': customer['id'],
               'lines': [{'description': 'Tomates', 'quantity': 2, 'unit_price_cents': 500}]}).json()
    assert order['total_cents'] == 1000
    assert a.post(f"/api/orders/{order['id']}/payments", headers=ha,
                  json={'amount_cents': 400}).status_code == 400
    payment_header = {**ha, 'Idempotency-Key': 'payment-order-001'}
    assert a.post(f"/api/orders/{order['id']}/payments", headers=payment_header,
                  json={'amount_cents': 400}).json()['status'] == 'partial'
    assert a.post(f"/api/orders/{order['id']}/payments", headers=payment_header,
                  json={'amount_cents': 400}).json()['paid_cents'] == 400
    assert a.post(f"/api/orders/{order['id']}/payments", headers=payment_header,
                  json={'amount_cents': 300}).status_code == 409
    assert len(a.get(f"/api/orders/{order['id']}/payments").json()) == 1
    assert a.post(f"/api/orders/{order['id']}/payments", headers={**ha, 'Idempotency-Key': 'payment-order-002'},
                  json={'amount_cents': 700}).status_code == 409
    own_export, other_export = a.get('/api/export').json(), b.get('/api/export').json()
    assert not other_export['plots'] and not other_export['payments']
    assert len(own_export['plots']) == 1
    assert len(own_export['stock_movements']) == 2
    assert len(own_export['order_lines']) == 1
    assert len(own_export['payments']) == 1


def test_csrf_roles_and_geometry():
    owner = TestClient(app)
    h = register(owner, 3)
    assert owner.post('/api/plots', json={'name': 'Sin token'}).status_code == 403
    invalid = {'type': 'Polygon', 'coordinates': [[[0, 0], [1, 1], [0, 1], [1, 0], [0, 0]]]}
    assert owner.post('/api/plots', headers=h, json={'name': 'Cruce', 'polygon': invalid}).status_code == 422
    member = owner.post('/api/admin/members', headers=h, json={
        'name': 'Operario', 'email': 'operario@example.com', 'role': 'worker'})
    assert member.status_code == 201, member.text
    worker = TestClient(app)
    assert worker.post('/api/login', json={'email': 'operario@example.com',
                                           'password': member.json()['temporary_password']}).status_code == 200
    hw = {'X-CSRF-Token': worker.get('/api/me').json()['csrf_token']}
    assert worker.post('/api/plots', headers=hw, json={'name': 'No permitido'}).status_code == 403
    assert worker.get('/api/customers').status_code == 403
    assert worker.get('/api/plan').status_code == 403
    assert worker.get('/api/tasks').status_code == 403
    assert worker.post('/api/change-password', headers=hw, json={
        'current_password': member.json()['temporary_password'],
        'new_password': 'otra-clave-segura-123'}).status_code == 200
    assert worker.get('/api/me').status_code == 401
    assert worker.post('/api/login', json={'email': 'operario@example.com',
                                          'password': 'otra-clave-segura-123'}).status_code == 200
    assert worker.get('/api/tasks').status_code == 200
    assert owner.get('/api/plan').json()['billing_configured'] is False


def test_weather_uses_free_provider_cache_and_tenant_boundary(monkeypatch):
    from app import main
    c = TestClient(app)
    h = register(c, 4)
    other = TestClient(app)
    register(other, 44)
    plot = c.post('/api/plots', headers=h, json={'name': 'Vega', 'centroid_lat': 40,
                                                 'centroid_lon': -4}).json()
    monkeypatch.delenv('OPEN_METEO_API_KEY', raising=False)
    calls = []

    class Forecast:
        def raise_for_status(self):
            pass

        def json(self):
            return {'current': {'time': '2026-10-24T12:00', 'temperature_2m': 19.5,
                                'precipitation': 0, 'wind_speed_10m': 8},
                    'hourly': {'time': ['2026-10-24T12:00'],
                               'precipitation_probability': [20]}}

    def forecast(url, *, params, timeout):
        calls.append((url, params, timeout))
        return Forecast()

    monkeypatch.setattr(main.httpx, 'get', forecast)
    assert c.get('/api/me').json()['weather']['configured'] is True
    response = c.get('/api/weather', params={'plot_id': plot['id']})
    assert response.status_code == 200, response.text
    assert response.json()['temperature_c'] == 19.5
    assert response.json()['precipitation_probability'] == 20
    assert response.json()['observed_at'] == '2026-10-24T12:00Z'
    assert len(calls) == 1
    assert calls[0][0] == 'https://api.open-meteo.com/v1/forecast'
    assert calls[0][2] == 8
    assert 'apikey' not in calls[0][1]
    assert c.get('/api/weather', params={'plot_id': plot['id']}).status_code == 200
    assert len(calls) == 1
    assert other.get('/api/weather', params={'plot_id': plot['id']}).status_code == 404


def test_crop_activity_and_lot_traceability_stay_within_company():
    a, b = TestClient(app), TestClient(app)
    ha, hb = register(a, 7), register(b, 8)
    plot = a.post('/api/plots', headers=ha, json={'name': 'Huerto trazable'}).json()
    planting = a.post('/api/plantings', headers=ha, json={
        'plot_id': plot['id'], 'crop_name': 'Tomate', 'variety': 'Raf'}).json()
    base = {'plot_id': plot['id'], 'kind': 'cosecha', 'performed_at': '2026-10-23',
            'quantity': 100, 'quantity_unit': 'kg'}
    assert a.post('/api/activities', headers=ha, json=base).status_code == 422
    assert a.post('/api/activities', headers=ha, json={**base, 'planting_id': planting['id'],
                                                       'quantity_unit': None}).status_code == 422
    assert a.post('/api/activities', headers=ha, json={**base, 'planting_id': planting['id'],
                                                       'quantity': 0.005}).status_code == 422
    assert a.post('/api/activities', headers=ha, json={**base, 'planting_id': planting['id'],
                                                       'quantity': 10**12}).status_code == 422
    assert b.post('/api/activities', headers=hb, json={**base, 'planting_id': planting['id']}).status_code == 404
    harvest = a.post('/api/activities', headers=ha,
                     json={**base, 'planting_id': planting['id']})
    assert harvest.status_code == 201, harvest.text
    assert harvest.json()['planting_id'] == planting['id']
    assert len(a.get('/api/activities', params={'planting_id': planting['id']}).json()) == 1
    assert b.get('/api/activities', params={'planting_id': planting['id']}).status_code == 404
    item = a.post('/api/inventory', headers=ha, json={
        'name': 'Tomate Raf', 'crop_name': 'Tomate', 'unit': 'kg', 'track_lots': True}).json()
    movement = {'item_id': item['id'], 'delta': 100, 'reason': 'Cosecha de octubre',
                'lot_code': 'TOM-2026-01', 'source_activity_id': harvest.json()['id']}
    assert a.post('/api/inventory/movements', headers=ha, json={**movement, 'lot_code': None}).status_code == 422
    assert a.post('/api/inventory/movements', headers=ha, json={**movement, 'delta': 0.0004}).status_code == 422
    assert a.post('/api/inventory/movements', headers=ha, json={**movement, 'delta': 10**11}).status_code == 422
    mismatched = a.post('/api/inventory', headers=ha, json={
        'name': 'Patata', 'crop_name': 'Patata', 'unit': 'kg', 'track_lots': True}).json()
    assert a.post('/api/inventory/movements', headers=ha, json={
        **movement, 'item_id': mismatched['id']}).status_code == 422
    assert b.post('/api/inventory/movements', headers=hb, json=movement).status_code == 404
    assert a.post('/api/inventory/movements', headers=ha, json=movement).status_code == 201
    another_harvest = a.post('/api/activities', headers=ha,
                             json={**base, 'planting_id': planting['id'], 'quantity': 10}).json()
    assert a.post('/api/inventory/movements', headers=ha, json={
        **movement, 'delta': 10, 'source_activity_id': another_harvest['id']}).status_code == 409
    assert a.post('/api/inventory/movements', headers=ha, json={**movement, 'delta': 1}).status_code == 409
    assert a.post('/api/inventory/movements', headers=ha, json={
        'item_id': item['id'], 'delta': -30, 'reason': 'Salida de lote',
        'lot_code': 'tom-2026-01'}).json()['quantity'] == 70
    assert a.get('/api/inventory/lots', params={'item_id': item['id']}).json() == [{
        'lot_code': 'TOM-2026-01', 'quantity': 70, 'source_activity_id': harvest.json()['id']}]
    history = a.get(f"/api/inventory/{item['id']}/movements").json()
    assert history[0]['created_at'].endswith('+00:00')
    assert a.post('/api/inventory/movements', headers=ha, json={
        'item_id': item['id'], 'delta': -71, 'reason': 'Exceso', 'lot_code': 'TOM-2026-01'}).status_code == 409
    assert b.get('/api/inventory/lots', params={'item_id': item['id']}).status_code == 404
    exported = a.get('/api/export').json()
    assert exported['activities'][0]['quantity_unit'] == 'kg'
    assert exported['stock_movements'][0]['lot_code'] == 'TOM-2026-01'


def test_order_lot_allocation_is_atomic_idempotent_and_tenant_scoped():
    a, b = TestClient(app), TestClient(app)
    ha, hb = register(a, 9), register(b, 10)
    customer = a.post('/api/customers', headers=ha, json={'name': 'Frutería Norte'}).json()
    other_customer = b.post('/api/customers', headers=hb, json={'name': 'Frutería Sur'}).json()
    item = a.post('/api/inventory', headers=ha, json={
        'name': 'Tomate de venta', 'crop_name': 'Tomate', 'unit': 'kg', 'track_lots': True}).json()
    assert a.post('/api/inventory/movements', headers=ha, json={
        'item_id': item['id'], 'delta': 5, 'reason': 'Entrada inicial',
        'lot_code': 'TOM-01'}).status_code == 201
    lines = [{'description': 'Tomate', 'quantity': 3, 'unit_price_cents': 250,
              'inventory_item_id': item['id'], 'lot_code': 'tom-01'},
             {'description': 'Servicio de reparto', 'quantity': 1, 'unit_price_cents': 100}]
    order_data = {'customer_id': customer['id'], 'lines': lines}
    assert a.post('/api/orders', headers=ha, json=order_data).status_code == 400
    assert b.post('/api/orders', headers={**hb, 'Idempotency-Key': 'other-company-001'},
                  json={'customer_id': other_customer['id'], 'lines': lines}).status_code == 404
    headers = {**ha, 'Idempotency-Key': 'order-with-lot-001'}
    response = a.post('/api/orders', headers=headers, json=order_data)
    assert response.status_code == 201, response.text
    order = response.json()
    assert order['status'] == 'open' and order['total_cents'] == 850
    assert a.post('/api/orders', headers=headers, json=order_data).json()['id'] == order['id']
    assert a.post('/api/orders', headers=headers,
                  json={**order_data, 'lines': [lines[0]]}).status_code == 409
    order_lines = a.get(f"/api/orders/{order['id']}/lines").json()
    linked = next(line for line in order_lines if line['inventory_item_id'])
    assert linked['lot_code'] == 'TOM-01' and linked['unit'] == 'kg'
    assert b.get(f"/api/orders/{order['id']}/lines").status_code == 404
    movements = a.get(f"/api/inventory/{item['id']}/movements").json()
    assert len(movements) == 2
    assert movements[0]['delta'] == -3 and movements[0]['order_line_id'] == linked['id']
    assert movements[0]['order_id'] == order['id']
    assert a.get('/api/inventory/lots', params={'item_id': item['id']}).json()[0]['quantity'] == 2
    before = len(a.get('/api/orders').json())
    insufficient = {'customer_id': customer['id'], 'lines': [
        {**lines[0], 'quantity': 1.5}, {**lines[0], 'quantity': 1.5}]}
    assert a.post('/api/orders', headers={**ha, 'Idempotency-Key': 'order-too-many-001'},
                  json=insufficient).status_code == 409
    assert len(a.get('/api/orders').json()) == before
    assert len(a.get(f"/api/inventory/{item['id']}/movements").json()) == 2
    export = a.get('/api/export').json()
    assert any(line['lot_code'] == 'TOM-01' for line in export['order_lines'])
    assert any(movement['order_line_id'] == linked['id'] for movement in export['stock_movements'])
    member = a.post('/api/admin/members', headers=ha, json={
        'name': 'Comercial', 'email': 'comercial-lotes@example.com', 'role': 'sales'}).json()
    sales = TestClient(app)
    assert sales.post('/api/login', json={'email': 'comercial-lotes@example.com',
                                         'password': member['temporary_password']}).status_code == 200
    hs = {'X-CSRF-Token': sales.get('/api/me').json()['csrf_token']}
    assert sales.post('/api/change-password', headers=hs, json={
        'current_password': member['temporary_password'],
        'new_password': 'clave-comercial-segura'}).status_code == 200
    assert sales.post('/api/login', json={'email': 'comercial-lotes@example.com',
                                         'password': 'clave-comercial-segura'}).status_code == 200
    hs = {'X-CSRF-Token': sales.get('/api/me').json()['csrf_token']}
    assert sales.post('/api/inventory/movements', headers=hs, json={
        'item_id': item['id'], 'delta': -1, 'reason': 'Ajuste libre',
        'lot_code': 'TOM-01'}).status_code == 403
    final_order = sales.post('/api/orders', headers={**hs, 'Idempotency-Key': 'sales-order-lot-001'},
                             json={'customer_id': customer['id'], 'lines': [
                                 {**lines[0], 'quantity': 2}]})
    assert final_order.status_code == 201, final_order.text
    assert a.get('/api/inventory/lots', params={'item_id': item['id']}).json() == []


def test_login_rate_limit():
    c = TestClient(app)
    register(c, 5)
    for _ in range(5):
        assert c.post('/api/login', json={'email': 'persona5@example.com', 'password': 'equivocada'}).status_code == 401
    assert c.post('/api/login', json={'email': 'persona5@example.com',
                                     'password': 'una-clave-segura-123'}).status_code == 429


def test_stripe_event_order_uses_current_provider_state(monkeypatch):
    from app import main
    from app.db import SessionLocal
    from app.models import Organization
    from sqlalchemy import select
    c = TestClient(app)
    register(c, 6)
    with SessionLocal() as db:
        org = db.scalar(select(Organization).where(Organization.name == 'Empresa 6'))
        org_id = org.id
    monkeypatch.setenv('STRIPE_WEBHOOK_SECRET', 'whsec-test')
    monkeypatch.setenv('STRIPE_SECRET_KEY', 'sk_test_dummy')
    current = {'id': 'sub_1', 'customer': 'cus_1', 'status': 'active'}
    monkeypatch.setattr(main.stripe.Subscription, 'retrieve', lambda _: current)
    events = [
        {'id': 'evt_create', 'type': 'customer.subscription.created',
         'data': {'object': {'id': 'sub_1', 'customer': 'cus_1', 'metadata': {'organization_id': org_id}, 'status': 'active'}}},
        {'id': 'evt_checkout', 'type': 'checkout.session.completed',
         'data': {'object': {'client_reference_id': org_id, 'customer': 'cus_1', 'subscription': 'sub_1'}}},
    ]
    monkeypatch.setattr(main.stripe.Webhook, 'construct_event', lambda *args: events.pop(0))
    assert c.post('/api/webhooks/stripe', content=b'{}').status_code == 200
    assert c.post('/api/webhooks/stripe', content=b'{}').status_code == 200
    with SessionLocal() as db:
        assert db.get(Organization, org_id).subscription_status == 'active'
    current['status'] = 'canceled'
    events = [
        {'id': 'evt_delete', 'type': 'customer.subscription.deleted',
         'data': {'object': {'id': 'sub_1', 'customer': 'cus_1', 'metadata': {'organization_id': org_id}, 'status': 'canceled'}}},
        {'id': 'evt_old_update', 'type': 'customer.subscription.updated',
         'data': {'object': {'id': 'sub_1', 'customer': 'cus_1', 'metadata': {'organization_id': org_id}, 'status': 'active'}}},
    ]
    assert c.post('/api/webhooks/stripe', content=b'{}').status_code == 200
    assert c.post('/api/webhooks/stripe', content=b'{}').status_code == 200
    with SessionLocal() as db:
        assert db.get(Organization, org_id).subscription_status == 'canceled'


def test_mysql_configuration_and_schema_compile(monkeypatch):
    import pytest
    from sqlalchemy import select
    from sqlalchemy.schema import CreateIndex, CreateTable
    from sqlalchemy.dialects import mysql
    from app.db import Base, database_url
    from app.models import InventoryItem

    monkeypatch.delenv('DATABASE_URL', raising=False)
    monkeypatch.setenv('MYSQL_DATABASE', 'mowapp')
    monkeypatch.setenv('MYSQL_USER', 'mowapp_user')
    monkeypatch.setenv('MYSQL_PASSWORD', 'clave:@/ con espacios')
    monkeypatch.setenv('MYSQL_HOST', '127.0.0.1')
    monkeypatch.setenv('MYSQL_PORT', '3306')
    url = database_url()
    assert url.drivername == 'mysql+pymysql'
    assert url.password == 'clave:@/ con espacios'
    assert url.query['charset'] == 'utf8mb4'
    monkeypatch.delenv('MYSQL_DATABASE')
    with pytest.raises(RuntimeError, match='MYSQL_DATABASE'):
        database_url()
    for table in Base.metadata.sorted_tables:
        assert str(CreateTable(table).compile(dialect=mysql.dialect()))
        for index in table.indexes:
            assert str(CreateIndex(index).compile(dialect=mysql.dialect()))
    lock_sql = str(select(InventoryItem).with_for_update().compile(dialect=mysql.dialect()))
    assert 'FOR UPDATE' in lock_sql
