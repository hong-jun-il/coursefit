"""처음 로그인한 학생에게 줄 커뮤니티 닉네임. "근엄한 날치"처럼 점잖은 말과 엉뚱한 동물·생선을 붙인다.

외모를 평가하거나 놀리는 말은 넣지 않는다. 형용사와 동물을 합쳐 띄어쓰기까지 10자를 넘지 않는다.
"""

import random

ADJECTIVES = (
    "근엄한", "비장한", "우아한", "고독한", "진지한", "박식한", "신중한", "냉철한", "늠름한", "단호한",
    "노련한", "침착한", "당당한", "고고한", "학구적인", "철학적인", "성실한", "꼼꼼한", "부지런한", "느긋한",
    "수줍은", "용감한", "엉뚱한", "수상한", "졸린", "배고픈", "바쁜", "몽롱한", "상냥한", "씩씩한",
    "명랑한", "다정한", "의젓한", "겸손한", "조용한", "무심한", "태연한",
)  # fmt: skip

ANIMALS = (
    "날치", "개복치", "고등어", "꽁치", "전갱이", "멸치", "쥐치", "아귀", "도루묵", "넙치",
    "우럭", "메기", "미꾸라지", "해마", "해삼", "멍게", "문어", "오징어", "꼴뚜기", "갈치",
    "복어", "망둥어", "가오리", "펭귄", "카피바라", "미어캣", "알파카", "너구리", "수달", "오리너구리",
    "나무늘보", "두더지", "고슴도치", "다람쥐", "비둘기", "오리", "거위", "두루미", "올빼미", "판다",
)  # fmt: skip

ALL = tuple(f"{adjective} {animal}" for adjective in ADJECTIVES for animal in ANIMALS)


def pick(taken: set[str], rng: random.Random | None = None) -> str:
    """아직 아무도 쓰지 않는 조합 하나. 조합이 다 찼으면 짧은 조합 뒤에 숫자를 붙인다 ("졸린 오리42")."""
    rng = rng or random.Random()
    free = [name for name in ALL if name.lower() not in taken]
    if free:
        return rng.choice(free)
    short = [name for name in ALL if len(name) <= 7]
    while True:
        name = f"{rng.choice(short)}{rng.randint(10, 999)}"
        if name.lower() not in taken:
            return name
