from fastapi import APIRouter

from app.api.v1 import (
    auth,
    categories,
    chapters,
    contact,
    courses,
    dashboard,
    events,
    lessons,
    # PLACEHOLDER: PDF materials module disabled until Cloudflare R2 is configured
    # materials,
    portfolio,
)

api_router = APIRouter()
api_router.include_router(auth.router)
api_router.include_router(dashboard.router)
api_router.include_router(events.router)
api_router.include_router(portfolio.router)
api_router.include_router(categories.router)
api_router.include_router(courses.router)
api_router.include_router(chapters.router)
api_router.include_router(lessons.router)
# PLACEHOLDER: Re-enable PDF materials routes once Cloudflare R2 credentials are added
# api_router.include_router(materials.router)
api_router.include_router(contact.router)
