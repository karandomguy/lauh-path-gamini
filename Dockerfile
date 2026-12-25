# The voice server for the public page. GitHub serves everything you see, so this holds no pictures and no sounds.
FROM python:3.13-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY server server
COPY data data
USER nobody
CMD exec python -m uvicorn server.online:app --host 0.0.0.0 --port ${PORT:-8080} --ws-max-size 65536 --log-level warning
