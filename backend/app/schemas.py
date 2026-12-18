from typing import Dict, List

from pydantic import BaseModel


class SolveRequest(BaseModel):
    face_state: Dict[str, List[str]]


class SolveResponse(BaseModel):
    solution: str
