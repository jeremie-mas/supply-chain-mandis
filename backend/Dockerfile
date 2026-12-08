# Image du backend Django (API, temps réel, fichiers) : voir deploy/docker-compose.yml
FROM python:3.12-slim

ENV PYTHONDONTWRITEBYTECODE=1 \
    PYTHONUNBUFFERED=1 \
    PIP_NO_CACHE_DIR=1 \
    FILES_ROOT=/data/files

WORKDIR /app

COPY requirements.txt .
RUN pip install -r requirements.txt

COPY . .
# Fins de ligne Unix pour le script de démarrage (dépôt cloné sous Windows)
RUN sed -i 's/\r$//' docker-entrypoint.sh \
    && useradd --system --uid 1000 --home /app app \
    && mkdir -p /data/files /app/staticfiles \
    && chown -R app /data /app/staticfiles

USER app
EXPOSE 8000

HEALTHCHECK --interval=30s --timeout=5s --start-period=40s --retries=3 \
    CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://localhost:8000/healthz', timeout=4).status == 200 else 1)"

ENTRYPOINT ["sh", "/app/docker-entrypoint.sh"]
# gthread : les appels à l'assistant IA peuvent durer jusqu'à une minute
CMD ["gunicorn", "config.wsgi:application", "--bind", "0.0.0.0:8000", "--workers", "3", "--threads", "4", "--timeout", "120", "--access-logfile", "-"]
