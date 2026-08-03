FROM python:3.12-slim
WORKDIR /app
RUN pip install --no-cache-dir "crawl4ai[all]" && playwright install --with-deps chromium
EXPOSE 11235
CMD ["crawl4ai-server", "--host", "0.0.0.0", "--port", "11235"]