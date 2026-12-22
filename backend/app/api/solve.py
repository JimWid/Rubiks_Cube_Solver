from fastapi import APIRouter, HTTPException

from ..schemas import SolveRequest, SolveResponse
from ..solver import solve_cube

router = APIRouter(prefix="/api")


@router.post("/solve", response_model=SolveResponse)
def solve(payload: SolveRequest):
    try:
        solution = solve_cube(payload.face_state)
    except Exception as e:
        raise HTTPException(status_code=400, detail=f"Solver Error: {e}") from e

    return SolveResponse(solution=solution)
