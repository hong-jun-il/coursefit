"""학생 쪽 데이터 모델. 테이블 설계(온보딩_데이터구조.md)의 B, C 묶음에 대응한다."""

from typing import Literal

from pydantic import BaseModel, Field

Category = Literal["교필", "선필교", "일교", "전기", "전필", "전선", "일선"]
MAJOR_CATEGORIES = ("전기", "전필", "전선")
ProgramType = Literal["conv1", "conv2", "intensive"]
Branch = Literal["confirmed", "freshman", "first_year_done", "undeclared", "dept_major"]


class TakenCourse(BaseModel):
    code: str | None
    name: str
    credits: float
    grade: str | None = None
    category: Category
    slot: int | None = None  # 귀속 트랙 (1, 2). 종합정보시스템 기록을 그대로 둔다.
    liberal_group: Literal["basic", "selective", "free"] | None = None
    liberal_area: str | None = None
    taken_year: int
    taken_term: int
    state: Literal["done", "in_progress"] = "done"
    retake: bool = False  # 이미 학점을 받은 과목을 다시 듣는 중이다 (새로 느는 학점이 없어 credits가 0이다)


class Program(BaseModel):
    type: ProgramType = "conv1"
    track1: str | None = None
    track2: str | None = None
    status: Literal["confirmed", "planned", "none"] = "none"


class Activity(BaseModel):
    name: str
    kind: str
    note: str | None = None
    related_units: list[str] = Field(default_factory=list)


class PastActivity(BaseModel):
    """학생이 지난 학기에 했다고 직접 적은 활동 (비교과, 자격증, 교외)."""

    year: int
    term: int
    lane: str
    name: str
    activity: str | None = None  # 교외일 때 어떤 활동인지


class Student(BaseModel):
    id: str
    name: str
    cohort: int
    admission_unit_id: str
    day_night: str = "주간"
    year: int  # 지금 다니는(또는 곧 시작할) 학년
    term: int
    calendar_year: int
    calendar_term: int
    program: Program
    points: int = 0
    courses: list[TakenCourse] = Field(default_factory=list)
    activities: list[Activity] = Field(default_factory=list)
    past_activities: list[PastActivity] = Field(default_factory=list)  # DB에서 읽어 붙인다 (세션에는 없다)
    certified_slots: list[int] = Field(default_factory=list)  # 졸업 인증을 통과한 트랙 (1, 2)
    # 학점을 받지 못한(F, NP) 과목의 학점. 키는 "달력연도-학기"다. 이수 과목에는 넣지 않으므로 따로 둔다.
    failed_credits: dict[str, float] = Field(default_factory=dict)
    # 그 가운데 F만. 평점에 0점으로 들어간다 (NP는 평점에 들어가지 않는다).
    f_credits: dict[str, float] = Field(default_factory=dict)


class InterestTest(BaseModel):
    answers: dict[int, int] = Field(default_factory=dict)
    chosen: list[str] | None = None  # 동점일 때 학생이 고른 유형


class Onboarding(BaseModel):
    """학생당 1행. 저장하는 상태는 갈래, 지나온 확인 단계, 완료 시각뿐이고 나머지는 답한 내용이다."""

    branch: Branch
    consent: bool = False
    passed: list[str] = Field(default_factory=list)  # 데이터를 만들지 않는 확인형 단계
    way: Literal["career", "test", "browse"] | None = None
    single: bool | None = None  # 학과·전공 소속: 제1전공만 할지
    career: str | None = None  # 하고 싶은 일의 직군 (career_fields.json)
    career_unknown: bool = False  # "아직 모르겠어요". 테스트로 넘어간다
    job: str | None = None  # 하는 일 (career_jobs.json)
    track1: str | None = None
    direction: Literal["deepen", "widen", "mix"] | None = None  # 2트랙을 고르는 방향
    track2_ids: list[str] = Field(default_factory=list)
    browse_ids: list[str] = Field(default_factory=list)  # 둘러보기에서 담은 1트랙 후보 (3개까지)
    test: InterestTest = Field(default_factory=InterestTest)
    completed_at: str | None = None
