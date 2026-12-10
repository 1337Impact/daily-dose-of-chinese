import pytest

from app.ratelimit import Limited, RateLimiter
from tests.conftest import login, pcm


class Clock:
    def __init__(self):
        self.t = 1000.0

    def __call__(self):
        return self.t


def test_sliding_window():
    clock = Clock()
    rl = RateLimiter({"b": (3, 60)}, clock)
    for _ in range(3):
        rl.hit("b", "k")
    with pytest.raises(Limited) as e:
        rl.hit("b", "k")
    assert e.value.retry_after == 60
    rl.hit("b", "other")  # keys are independent
    clock.t += 30
    with pytest.raises(Limited) as e:
        rl.hit("b", "k")
    assert e.value.retry_after == 30
    clock.t += 31
    rl.hit("b", "k")


def test_sign_in_attempts_are_limited_per_ip(make_client, pool):
    with pool.connection() as c:
        c.execute("TRUNCATE users CASCADE")
    client = make_client(limits={"ip": (1000, 60), "auth_ip": (3, 600), "user": (1000, 60),
                                 "check_user": (1000, 60), "check_user_day": (1000, 86400)})
    for _ in range(3):
        assert client.post("/v1/auth/dev", json={"email": "a@example.com"}).status_code == 200
    r = client.post("/v1/auth/dev", json={"email": "a@example.com"})
    assert r.status_code == 429 and int(r.headers["retry-after"]) > 0
    assert r.json()["code"] == "rate_limited"
    # another visitor (different forwarded IP) is not affected
    other = client.post("/v1/auth/dev", json={"email": "a@example.com"}, headers={"X-Client-IP": "198.51.100.1"})
    assert other.status_code == 200


def test_answer_checks_are_limited_per_user(make_client, pool, recognizer):
    with pool.connection() as c:
        c.execute("TRUNCATE users CASCADE")
    client = make_client(limits={"ip": (1000, 60), "auth_ip": (100, 600), "user": (1000, 60),
                                 "check_user": (5, 60), "check_user_day": (1000, 86400)})
    h = login(client)
    recognizer.text = "贵"
    codes = [client.post("/v1/answers/check", params={"word": "贵"}, headers=h, content=pcm()).status_code
             for _ in range(6)]
    assert codes == [200] * 5 + [429]
    other = login(client, "b@example.com")
    assert client.post("/v1/answers/check", params={"word": "贵"}, headers=other, content=pcm()).status_code == 200


def test_forwarded_ip_is_ignored_without_the_proxy_key(make_client, pool):
    client = make_client(limits={"ip": (2, 60), "auth_ip": (100, 600), "user": (100, 60),
                                 "check_user": (100, 60), "check_user_day": (100, 86400)})
    for _ in range(2):
        client.get("/v1/status")
    assert client.get("/v1/status").status_code == 429
    # a fresh forwarded IP gets its own budget only because the proxy key is present
    assert client.get("/v1/status", headers={"X-Client-IP": "198.51.100.9"}).status_code == 200
