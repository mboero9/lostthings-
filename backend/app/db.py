from contextlib import contextmanager
from functools import lru_cache

from psycopg.rows import dict_row
from psycopg_pool import ConnectionPool

from .config import settings


@lru_cache
def pool():
    return ConnectionPool(
        settings().database_url,
        min_size=1,
        max_size=10,
        kwargs={"row_factory": dict_row},
        open=True,
    )


@contextmanager
def transaction():
    with pool().connection() as connection:
        with connection.transaction():
            yield connection


def connection():
    with transaction() as conn:
        yield conn
