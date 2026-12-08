from django.contrib import admin
from django.urls import path, include
from django.conf import settings
from django.conf.urls.static import static

from apps.common.postgrest import PostgrestView, RpcView
from apps.documents import storage
from apps.realtime.views import ChangesView
from apps.assistant.views import AssistantView
from apps.common.health import healthz


urlpatterns = [
    path('admin/', admin.site.urls),
    
    # API v1 routes
    path('api/v1/auth/', include('apps.accounts.urls')),
    path('api/v1/catalog/', include('apps.catalog.urls')),
    path('api/v1/inventory/', include('apps.inventory.urls')),
    path('api/v1/orders/', include('apps.orders.urls')),
    path('api/v1/subscriptions/', include('apps.subscriptions.urls')),
    path('api/v1/documents/', include('apps.documents.urls')),
    path('api/v1/activity/', include('apps.activity.urls')),

    # API au format PostgREST, pour le client du front (@supabase/postgrest-js)
    path('rest/v1/rpc/<str:function>', RpcView.as_view()),
    path('rest/v1/<str:table_name>', PostgrestView.as_view()),

    # Fichiers, mêmes chemins que Supabase Storage
    path('healthz', healthz),
    path('api/v1/assistant/', AssistantView.as_view()),
    path('realtime/v1/changes', ChangesView.as_view()),
    path('storage/v1/object/sign/<str:bucket>/<path:key>', storage.SignView.as_view()),
    path('storage/v1/object/public/<str:bucket>/<path:key>', storage.PublicView.as_view()),
    path('storage/v1/object/<str:bucket>/<path:key>', storage.ObjectView.as_view()),
    path('storage/v1/object/<str:bucket>', storage.RemoveView.as_view()),
]

try:
    from drf_spectacular.views import SpectacularAPIView, SpectacularSwaggerView, SpectacularRedocView
    urlpatterns += [
        path('api/schema/', SpectacularAPIView.as_view(), name='schema'),
        path('api/docs/swagger/', SpectacularSwaggerView.as_view(url_name='schema'), name='swagger-ui'),
        path('api/docs/redoc/', SpectacularRedocView.as_view(url_name='schema'), name='redoc'),
    ]
except ImportError:
    pass


if settings.DEBUG:
    urlpatterns += static(settings.MEDIA_URL, document_root=settings.MEDIA_ROOT)
