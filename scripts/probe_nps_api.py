"""국민연금 가입 사업장 내역 오픈API(공공데이터포털) 응답 형식 확인용.

인증키는 저장소 비밀값 DATA_GO_KR_KEY에서 읽고, 응답 본문만 data/raw/nps_api_probe.json에 저장한다(요청 주소는 남기지 않는다).
"""
import json
import os
import time
import urllib.parse
import urllib.request
from pathlib import Path

KEY = os.environ.get("DATA_GO_KR_KEY", "").strip()
BASE = "https://apis.data.go.kr/B552015/NpsBplcInfoInqireServiceV2/"
OUT = Path(__file__).resolve().parent.parent / "data" / "raw" / "nps_api_probe.json"


def get(op, params):
    q = urllib.parse.urlencode({"serviceKey": KEY, **params})
    try:
        req = urllib.request.Request(BASE + op + "?" + q, headers={"User-Agent": "Mozilla/5.0 (gbstatistics.kr)"})
        with urllib.request.urlopen(req, timeout=60) as r:
            body = r.read().decode("utf-8", "replace")
            return {"status": r.status, "body": body[:6000]}
    except Exception as e:  # noqa: BLE001
        msg = str(e).replace(KEY, "***") if KEY else str(e)
        return {"error": msg[:500]}


def main():
    if not KEY:
        raise SystemExit("DATA_GO_KR_KEY is empty")
    res = {}
    tries = [
        ("getBassInfoSearchV2", {"wkplNm": "포스코", "pageNo": 1, "numOfRows": 3, "dataType": "json"}),
        ("getBassInfoSearchV2", {"wkpl_nm": "포스코", "pageNo": 1, "numOfRows": 3}),
        ("getBassInfoSearchV2", {"ldongAddrMgplDgCd": "47", "ldongAddrMgplSgguCd": "111", "pageNo": 1, "numOfRows": 3, "dataType": "json"}),
        ("getBassInfoSearchV2", {"ldong_addr_mgpl_dg_cd": "47", "ldong_addr_mgpl_sggu_cd": "111", "pageNo": 1, "numOfRows": 3}),
    ]
    for op, p in tries:
        res[op + " " + ",".join(k for k in p if k not in ("pageNo", "numOfRows"))] = get(op, p)
        time.sleep(1)
    seq = None
    for v in res.values():
        b = v.get("body", "")
        for token in ("\"seq\":", "<seq>"):
            if token in b:
                part = b.split(token, 1)[1]
                seq = "".join(ch for ch in part[:30] if ch.isdigit())
                break
        if seq:
            break
    if seq:
        for op, p in [
            ("getDetailInfoSearchV2", {"seq": seq, "dataType": "json"}),
            ("getDetailInfoSearchV2", {"seq": seq}),
            ("getPdAcctoSttusInfoSearchV2", {"seq": seq, "dataType": "json"}),
            ("getPdAcctoSttusInfoSearchV2", {"seq": seq, "dataCrtYm": "202410", "dataType": "json"}),
            ("getPdAcctoSttusInfoSearchV2", {"seq": seq, "data_crt_ym": "202410"}),
        ]:
            res[op + " " + ",".join(k for k in p)] = get(op, p)
            time.sleep(1)
    OUT.parent.mkdir(parents=True, exist_ok=True)
    OUT.write_text(json.dumps({"seq": seq, "responses": res}, ensure_ascii=False, indent=1), encoding="utf-8")
    print("probe saved; seq found:", bool(seq))


if __name__ == "__main__":
    main()
