FROM python:3.12-slim

WORKDIR /app

COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt

COPY server.py .
COPY db.py .
COPY crypto_utils.py .
COPY static ./static

ENV HOST=0.0.0.0
ENV PORT=8080
ENV DATA_DIR=/app/data

RUN mkdir -p /app/data/uploads

EXPOSE 8080

CMD ["python", "server.py"]
