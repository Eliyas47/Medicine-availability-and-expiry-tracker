"""
Root URL configuration for Medicine Availability & Expiry Tracker API.
"""
from django.contrib import admin
from django.http import JsonResponse, HttpResponse
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static
from drf_spectacular.views import (
    SpectacularAPIView,
    SpectacularSwaggerView,
    SpectacularRedocView,
)


def api_root(request):
    """Friendly root landing response for http://127.0.0.1:8000/ (HTML for browsers, JSON for API clients)."""
    accept = request.META.get("HTTP_ACCEPT", "")
    if "text/html" in accept:
        html = """<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>MedTracker ERP API</title>
  <style>
    body { font-family: system-ui, sans-serif; background: #f8fafc; color: #0f172a; margin: 0; padding: 3rem 1.5rem; }
    .card { max-width: 640px; margin: 0 auto; background: #fff; border: 1px solid #e2e8f0; border-radius: 12px; padding: 2rem; box-shadow: 0 1px 3px rgba(0,0,0,.06); }
    h1 { margin-top: 0; color: #0d9488; }
    ul { line-height: 1.9; padding-left: 1.25rem; }
    a { color: #0d9488; font-weight: 600; text-decoration: none; }
    a:hover { text-decoration: underline; }
    .badge { display: inline-block; background: #ccfbf1; color: #0f766e; font-size: 12px; font-weight: 600; padding: 2px 10px; border-radius: 999px; }
  </style>
</head>
<body>
  <div class="card">
    <span class="badge">API Running</span>
    <h1>Medicine Availability &amp; Expiry Tracker ERP</h1>
    <p>The Django REST API backend is online. Use the links below to explore endpoints or open the web application:</p>
    <ul>
      <li><a href="http://localhost:5173/">Open Frontend Web App (http://localhost:5173/)</a></li>
      <li><a href="/api/docs/">Interactive Swagger API Docs (/api/docs/)</a></li>
      <li><a href="/api/redoc/">ReDoc API Specification (/api/redoc/)</a></li>
      <li><a href="/admin/">Django Admin Console (/admin/)</a></li>
      <li><a href="/api/health/">Health Check (/api/health/)</a></li>
    </ul>
  </div>
</body>
</html>"""
        return HttpResponse(html)
    return JsonResponse({
        "status": "ok",
        "service": "Medicine Availability & Expiry Tracker ERP API",
        "docs": "/api/docs/",
        "redoc": "/api/redoc/",
        "admin": "/admin/",
        "health": "/api/health/",
    })


def health_check(request):
    return JsonResponse({"status": "healthy"})


urlpatterns = [
    path("", api_root, name="api-root"),
    path("api/health/", health_check, name="api-health"),

    # Django admin
    path("admin/", admin.site.urls),

    # API routes
    path("api/auth/", include("apps.accounts.urls")),
    path("api/users/", include("apps.accounts.user_urls")),
    path("api/pharmacies/", include("apps.pharmacies.urls")),
    path("api/categories/", include("apps.medicines.category_urls")),
    path("api/medicines/", include("apps.medicines.urls")),
    path("api/batches/", include("apps.inventory.batch_urls")),
    path("api/movements/", include("apps.inventory.movement_urls")),
    path("api/dashboard/", include("apps.inventory.dashboard_urls")),
    path("api/availability/", include("apps.inventory.availability_urls")),
    path("api/reports/", include("apps.reports.urls")),
    path("api/audit/", include("apps.audit.urls")),
    path("api/config/", include("apps.inventory.config_urls")),
    path("api/procurement/", include("apps.procurement.urls")),
    path("api/sales/", include("apps.sales.urls")),
    path("api/transfers/", include("apps.transfers.urls")),
    path("api/finance/", include("apps.finance.urls")),

    # OpenAPI / Swagger
    path("api/schema/", SpectacularAPIView.as_view(), name="schema"),
    path("api/docs/", SpectacularSwaggerView.as_view(url_name="schema"), name="swagger-ui"),
    path("api/redoc/", SpectacularRedocView.as_view(url_name="schema"), name="redoc"),
]

if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
