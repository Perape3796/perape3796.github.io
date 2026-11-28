"""국가통계포털(KOSIS) 시군구 통계 내려받기.

GitHub Actions에서 실행하며, 인증키는 저장소 비밀값 KOSIS_KEY에서 읽는다(파일에 적지 않는다).
결과는 data/raw/ 아래 CSV로 저장하고, 실행 기록은 data/raw/fetch_log.json에 남긴다.

1) 국가데이터처 「광업·제조업조사」 시도(시군구)/산업분류별 주요지표(10명 이상), 2020~2024
2) 고용노동부 「사업체노동실태현황」 시군구별(9개도·8개시) 산업별 사업체수·종사자수, 2017~2024
"""
import csv
import json
import os
import sys
import time
import urllib.parse
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

KEY = os.environ.get("KOSIS_KEY", "").strip()
OUT = Path(__file__).resolve().parent.parent / "data" / "raw"
DATA_URL = "https://kosis.kr/openapi/Param/statisticsParameterData.do"
META_URL = "https://kosis.kr/openapi/statisticsData.do"
PAUSE = 1.6
log = {"started": datetime.now(timezone.utc).isoformat(), "calls": 0, "tables": {}, "errors": []}


def call(url, params, tries=5):
    query = "&".join(f"{k}={urllib.parse.quote(str(v), safe='+')}" for k, v in params.items())
    last = None
    for i in range(tries):
        try:
            req = urllib.request.Request(url + "?" + query, headers={"User-Agent": "Mozilla/5.0 (gbstatistics.kr data update)"})
            with urllib.request.urlopen(req, timeout=180) as r:
                text = r.read().decode("utf-8")
            log["calls"] += 1
            data = json.loads(text)
            if isinstance(data, dict) and data.get("err"):
                if str(data.get("err")) == "30":  # 조회 결과 없음
                    return []
                raise RuntimeError(f"KOSIS err {data.get('err')}: {data.get('errMsg')}")
            time.sleep(PAUSE)
            return data
        except Exception as e:  # noqa: BLE001
            last = e
            print(f"  retry {i + 1}: {e}", file=sys.stderr)
            time.sleep(8 * (i + 1))
    raise RuntimeError(f"failed after {tries} tries: {last}")


def meta(org, tbl):
    return call(META_URL, {"method": "getMeta", "type": "ITM", "apiKey": KEY, "orgId": org, "tblId": tbl,
                           "format": "json", "jsonVD": "Y"})


def rows(org, tbl, itm, objs, start, end):
    p = {"method": "getList", "apiKey": KEY, "format": "json", "jsonVD": "Y", "prdSe": "Y",
         "startPrdDe": start, "endPrdDe": end, "orgId": org, "tblId": tbl, "itmId": itm}
    for i in range(1, 9):
        p[f"objL{i}"] = objs[i - 1] if i <= len(objs) else ""
    return call(DATA_URL, p)


def write(name, header, records):
    OUT.mkdir(parents=True, exist_ok=True)
    with open(OUT / name, "w", encoding="utf-8-sig", newline="") as f:
        w = csv.writer(f)
        w.writerow(header)
        w.writerows(records)
    print(f"wrote {name}: {len(records)} rows")


def mining_manufacturing():
    org, tbl = "101", "DT_1FS1101"
    m = meta(org, tbl)
    inds = [x["ITM_ID"] for x in m if x["OBJ_ID"] == "B"
            and (x["ITM_ID"] in ("0", "B", "C") or (x["ITM_ID"].startswith("C") and len(x["ITM_ID"]) == 3))]
    items = ["T01", "T02", "T04", "T06"]
    recs, last_change = [], ""
    for year in range(2020, 2025):
        for itm in items:
            data = rows(org, tbl, itm, ["ALL", "+".join(inds)], str(year), str(year))
            for d in data:
                last_change = max(last_change, d.get("LST_CHN_DE", ""))
                recs.append([d["PRD_DE"], d["C1"], d["C1_NM"], d["C2"], d["C2_NM"], d["ITM_ID"], d["ITM_NM"],
                             d.get("UNIT_NM", ""), d["DT"]])
            print(f"  {tbl} {year} {itm}: {len(data)}")
    write("mmc_sigungu_2020_2024.csv", ["연도", "지역코드", "지역", "산업코드", "산업", "항목코드", "항목", "단위", "값"], recs)
    parents = {x["ITM_ID"]: x.get("UP_ITM_ID") or "" for x in m if x["OBJ_ID"] == "A"}
    (OUT / "mmc_regions.json").write_text(json.dumps(parents, ensure_ascii=False), encoding="utf-8")
    log["tables"][tbl] = {"org": "국가데이터처", "name": m[0].get("TBL_NM", "") if m else "", "rows": len(recs),
                          "industries": len(inds), "last_change": last_change}


def moel_establishments():
    org = "118"
    plan = [("DT_118N_SAUPN78", 2017, 2023, "9개도"), ("DT_118N_SAUPN75", 2017, 2023, "8개시"),
            ("DT_118N_SAUPM78", 2024, 2024, "9개도"), ("DT_118N_SAUPM75", 2024, 2024, "8개시")]
    recs = []
    for tbl, y0, y1, group in plan:
        m = meta(org, tbl)
        objs = []
        for x in m:
            if x["OBJ_ID"] != "ITEM" and x["OBJ_ID"] not in objs:
                objs.append(x["OBJ_ID"])
        zone = next(o for o in objs if "ZONE" in o.upper())
        ind = next(o for o in objs if "INDUSTRY" in o.upper())
        size = next(o for o in objs if "SIZE" in o.upper())
        size_all = next(x["ITM_ID"] for x in m if x["OBJ_ID"] == size and x["ITM_NM"] == "전규모")
        order = {zone: "ALL", ind: "ALL", size: size_all}
        obj_l = [order[o] for o in objs]
        parents = {x["ITM_ID"]: x.get("UP_ITM_ID") or "" for x in m if x["OBJ_ID"] == zone}
        n, last_change = 0, ""
        for year in range(y0, y1 + 1):
            for itm in ("16118ED_1", "16118ED_9A"):
                data = rows(org, tbl, itm, obj_l, str(year), str(year))
                for d in data:
                    cz = next(k for k in ("C1", "C2", "C3") if d.get(k + "_OBJ_NM", "").startswith("지역"))
                    ci = next(k for k in ("C1", "C2", "C3") if d.get(k + "_OBJ_NM", "").startswith("산업"))
                    last_change = max(last_change, d.get("LST_CHN_DE", ""))
                    recs.append([d["PRD_DE"], group, d[cz], d[cz + "_NM"], parents.get(d[cz], ""), d[ci], d[ci + "_NM"],
                                 d["ITM_ID"], d["ITM_NM"], d["DT"]])
                    n += 1
                print(f"  {tbl} {year} {itm}: {len(data)}")
        log["tables"][tbl] = {"org": "고용노동부", "name": m[0].get("TBL_NM", "") if m else "", "rows": n,
                              "last_change": last_change}
    write("moel_sigungu_2017_2024.csv", ["연도", "구분", "지역코드", "지역", "상위지역코드", "산업코드", "산업", "항목코드", "항목", "값"], recs)


def ksic_names():
    """한국표준산업분류(제11차) 코드와 이름 — 전국사업체조사 표의 산업 분류 목록에서 가져온다."""
    m = meta("101", "DT_1K52F01")
    recs = [[x["ITM_ID"], x["ITM_ID"][1:] if len(x["ITM_ID"]) > 1 else x["ITM_ID"], x["ITM_NM"], x.get("UP_ITM_ID") or ""]
            for x in m if x["OBJ_ID"] == "B"]
    write("ksic11_names.csv", ["코드", "숫자코드", "분류명", "상위코드"], recs)
    log["tables"]["DT_1K52F01(분류목록)"] = {"org": "국가데이터처", "rows": len(recs)}


def main():
    if not KEY:
        sys.exit("KOSIS_KEY is empty")
    for job in (ksic_names, mining_manufacturing, moel_establishments):
        try:
            job()
        except Exception as e:  # noqa: BLE001
            log["errors"].append(f"{job.__name__}: {e}")
            print(f"ERROR {job.__name__}: {e}", file=sys.stderr)
    log["finished"] = datetime.now(timezone.utc).isoformat()
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "fetch_log.json").write_text(json.dumps(log, ensure_ascii=False, indent=1), encoding="utf-8")
    if log["errors"]:
        print("finished with errors", file=sys.stderr)


if __name__ == "__main__":
    main()
