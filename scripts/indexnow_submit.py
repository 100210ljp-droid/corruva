#!/usr/bin/env python3
"""
Submit URLs to IndexNow (Bing / Yandex / Naver / Seznam / AI search crawlers).

Usage:
  python indexnow_submit.py https://corruva.com/blog/new-article
  python indexnow_submit.py URL1 URL2 ...
  python indexnow_submit.py --all          # submit every URL in sitemap.xml

Also appends any newly submitted blog URLs to gsc-submit-queue.md, the manual
checklist for Google Search Console "Request indexing". Google does not support
IndexNow and exposes no compliant API to request indexing for ordinary pages,
so each queue entry carries a one-click deep link that opens the GSC URL
Inspection page with the URL already filled in.
"""
import sys
import json
import urllib.request
import urllib.error
import urllib.parse
import re
import os

KEY = "002d4112b09444e8ac081b99ee0f66c6"
HOST = "corruva.com"
KEY_LOCATION = f"https://{HOST}/{KEY}.txt"
ENDPOINT = "https://api.indexnow.org/indexnow"
SITE_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
SITEMAP = os.path.join(SITE_ROOT, "sitemap.xml")
QUEUE = os.path.join(SITE_ROOT, "gsc-submit-queue.md")
GSC_RESOURCE = f"https://{HOST}"


def load_sitemap_urls():
    xml = open(SITEMAP, encoding="utf-8").read()
    return re.findall(r"<loc>([^<]+)</loc>", xml)


def normalize(url):
    url = url.strip().rstrip("/")
    # site convention: canonical URLs are extensionless (.html 308-redirects)
    if url.endswith(".html"):
        url = url[:-5]
    return url


def gsc_inspect_link(url):
    """One-click link to GSC URL Inspection with the URL pre-filled."""
    return (
        "https://search.google.com/search-console/inspect?resource_id="
        + urllib.parse.quote(GSC_RESOURCE, safe="")
        + "&url=" + urllib.parse.quote(url, safe="")
    )


def submit(urls):
    urls = list(dict.fromkeys(normalize(u) for u in urls))  # dedupe, preserve order
    payload = json.dumps({
        "host": HOST,
        "key": KEY,
        "keyLocation": KEY_LOCATION,
        "urlList": urls,
    }).encode("utf-8")
    req = urllib.request.Request(
        ENDPOINT,
        data=payload,
        headers={"Content-Type": "application/json; charset=utf-8"},
        method="POST",
    )
    try:
        with urllib.request.urlopen(req, timeout=30) as resp:
            code = resp.status
            body = resp.read().decode("utf-8", "ignore")
    except urllib.error.HTTPError as e:
        code = e.code
        body = e.read().decode("utf-8", "ignore")
    except Exception as e:
        print(f"ERROR: {type(e).__name__}: {e}")
        return False
    print(f"IndexNow HTTP {code} for {len(urls)} URL(s)")
    if body:
        print("response:", body[:300])
    return 200 <= code < 300


def update_queue(urls):
    """Append blog URLs to the GSC checklist, each with a one-click deep link."""
    blog_urls = [u for u in urls if "/blog/" in u]
    if not blog_urls:
        return
    if not os.path.exists(QUEUE):
        header = (
            "# Google Search Console — 提交清单（含一键深链）\n\n"
            "> Google 不支持 IndexNow，也没有开放普通页面自动请求收录的 API。"
            "以下 URL 已推送到 Bing/Yandex/AI 搜索；要在 Google 加速收录，"
            "点击每行深链会直接打开已预填 URL 的 GSC 检查页，登录后点 Request Indexing 即可"
            "（每天约 10–15 次限额，优先提交当天重点文章）。\n"
            "> 勾选 [x] 表示已在 GSC 提交过。\n\n"
        )
        open(QUEUE, "w", encoding="utf-8").write(header)
    existing = open(QUEUE, encoding="utf-8").read()
    to_add = [u for u in blog_urls if u not in existing]
    if not to_add:
        print("GSC queue: no new URLs to add")
        return
    with open(QUEUE, "a", encoding="utf-8") as f:
        for u in to_add:
            f.write(f"- [ ] {u} — [在 GSC 请求索引]({gsc_inspect_link(u)})\n")
    print(f"GSC queue: added {len(to_add)} URL(s) with deep links")


def main():
    args = sys.argv[1:]
    if not args:
        print(__doc__)
        sys.exit(1)
    if args[0] == "--all":
        urls = load_sitemap_urls()
    else:
        urls = args
    urls = list(dict.fromkeys(normalize(u) for u in urls))
    ok = submit(urls)
    if ok:
        update_queue(urls)
    sys.exit(0 if ok else 1)


if __name__ == "__main__":
    main()
