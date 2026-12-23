import os
from pathlib import Path
from sqlalchemy import create_engine, event
from sqlalchemy.engine import URL
from sqlalchemy.orm import DeclarativeBase, sessionmaker


class Base(DeclarativeBase):
    pass


def database_url():
    mysql_keys = ('MYSQL_DATABASE', 'MYSQL_USER', 'MYSQL_PASSWORD', 'MYSQL_HOST', 'MYSQL_PORT')
    mysql_requested = any(key in os.environ for key in mysql_keys)
    mysql_database = os.getenv('MYSQL_DATABASE')
    if mysql_requested:
        if os.getenv('DATABASE_URL'):
            raise RuntimeError('Configura MYSQL_* o DATABASE_URL, no ambos')
        mysql_user = os.getenv('MYSQL_USER')
        mysql_password = os.getenv('MYSQL_PASSWORD')
        if not mysql_database or not mysql_database.strip() or not mysql_user or not mysql_user.strip() or not mysql_password:
            raise RuntimeError('MYSQL_DATABASE, MYSQL_USER y MYSQL_PASSWORD son obligatorios para MySQL')
        return URL.create(
            'mysql+pymysql',
            username=mysql_user,
            password=mysql_password,
            host=os.getenv('MYSQL_HOST', '127.0.0.1'),
            port=int(os.getenv('MYSQL_PORT', '3306')),
            database=mysql_database,
            query={'charset': 'utf8mb4'},
        )
    default = Path(__file__).resolve().parents[1] / 'data' / 'mowapp.db'
    default.parent.mkdir(parents=True, exist_ok=True)
    return os.getenv('DATABASE_URL', f'sqlite:///{default.as_posix()}')


url = database_url()
is_sqlite = str(url).startswith('sqlite')
is_mysql = str(url).startswith('mysql')
# MySQL's default repeatable-read snapshot can predate a stock row lock; lot sums
# must see committed movements after another transaction releases that lock.
engine = create_engine(
    url,
    connect_args={'check_same_thread': False} if is_sqlite else {},
    pool_pre_ping=True,
    **({'isolation_level': 'READ COMMITTED'} if is_mysql else {}),
)
if engine.dialect.name == 'sqlite':
    @event.listens_for(engine, 'connect')
    def sqlite_setup(connection, _):
        cursor = connection.cursor()
        cursor.execute('PRAGMA foreign_keys=ON')
        cursor.execute('PRAGMA journal_mode=WAL')
        cursor.close()

SessionLocal = sessionmaker(bind=engine, expire_on_commit=False)


def session_scope():
    with SessionLocal() as db:
        yield db
