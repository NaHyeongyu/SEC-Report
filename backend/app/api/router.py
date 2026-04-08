from fastapi import APIRouter

from app.api.admin import router as admin_router
from app.api.health import router as health_router
from app.api.jobs import router as jobs_router
from app.api.market import router as market_router
from app.api.managers import router as managers_router
from app.api.stocks import router as stocks_router

api_router = APIRouter()
api_router.include_router(admin_router)
api_router.include_router(health_router)
api_router.include_router(market_router)
api_router.include_router(managers_router)
api_router.include_router(stocks_router)
api_router.include_router(jobs_router)
