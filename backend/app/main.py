from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .api import solve

app = FastAPI(title="Rubik's Solver API")

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:3000", "http://127.0.0.1:3000"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Including all the routers
app.include_router(solve.router)


@app.get("/")
def root():
    return {"message": "Rubik's Cube Solver Backend Running!"}


@app.get("/health")
def health():
    return {"status": "ok"}


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=8001)
