import json
import os
import re
import urllib.request
import xml.etree.ElementTree as ET

from html import unescape
from urllib.parse import urlparse, parse_qs, urljoin
from html.parser import HTMLParser
from pathlib import Path


BLOG_ID = "nettclean"
RSS_URL = f"https://rss.blog.naver.com/{BLOG_ID}.xml"

BASE_DIR = Path(__file__).resolve().parent

OUTPUT_FILE = BASE_DIR / "blog-posts.json"
IMAGE_DIR = BASE_DIR / "blog-images"

MAX_POSTS = 20

IMAGE_DIR.mkdir(exist_ok=True)


# 공통 요청 헤더
HEADERS = {
    "User-Agent": "Mozilla/5.0",
    "Referer": "https://blog.naver.com/"
}


# URL 데이터 불러오기
def fetch_url(url):

    request = urllib.request.Request(
        url,
        headers=HEADERS
    )

    with urllib.request.urlopen(
        request,
        timeout=30
    ) as response:

        return response.read()


# 블로그 글 번호 추출
def get_post_id(link):

    parsed = urlparse(link)

    match = re.search(r"/(\d+)", parsed.path)

    if match:
        return match.group(1)

    query = parse_qs(parsed.query)

    return query.get("logNo", [""])[0]


# HTML 이미지 주소 추출
class ImageParser(HTMLParser):

    def __init__(self):

        super().__init__()
        self.images = []

    def handle_starttag(self, tag, attrs):

        attrs = dict(attrs)

        if tag == "img":

            for key in ["data-src", "data-lazy-src", "src"]:

                value = attrs.get(key)

                if value:
                    self.images.append(value)

        if tag == "meta":

            if attrs.get("property") == "og:image":

                value = attrs.get("content")

                if value:
                    self.images.append(value)


# 이미지 주소 정리
def normalize_image_url(url):

    url = unescape(url).strip()

    url = urljoin("https://blog.naver.com/", url)

    parsed = urlparse(url)

    if parsed.scheme not in ("http", "https"):
        return ""

    if not parsed.hostname:
        return ""

    # 네이버 블로그 게시글 이미지
    allowed_domains = (
        "pstatic.net",
        "naver.net",
        "naver.com"
    )

    if not any(
        parsed.hostname == domain
        or parsed.hostname.endswith("." + domain)
        for domain in allowed_domains
    ):
        return ""

    # 프로필 및 기본 아이콘 제외
    excluded = [
        "profile",
        "blank.gif",
        "spacer",
        "icon_",
        "blogpfthumb"
    ]

    if any(word in url.lower() for word in excluded):
        return ""

    return url


# 이미지 후보 추출
def extract_images(html):

    parser = ImageParser()

    parser.feed(html)

    images = []

    for url in parser.images:

        url = normalize_image_url(url)

        if url and url not in images:

            images.append(url)

    return images


# 이미지 데이터 확인
def is_valid_image(data):

    if len(data) < 1000:
        return False

    return (
        data.startswith(b"\xff\xd8\xff")
        or data.startswith(b"\x89PNG\r\n\x1a\n")
        or (
            data.startswith(b"RIFF")
            and data[8:12] == b"WEBP"
        )
    )


# 이미지 다운로드
def download_image(image_url, image_path):

    try:

        data = fetch_url(image_url)

        if not is_valid_image(data):
            return False

        # 이미지 다운로드 성공 후에만 파일 저장
        temp_path = image_path.with_suffix(".tmp")

        temp_path.write_bytes(data)

        os.replace(temp_path, image_path)

        return True

    except Exception as e:

        print(f"이미지 다운로드 실패: {e}")

        return False


# 기존 이미지 확인
def existing_image(image_path):

    try:

        return (
            image_path.is_file()
            and is_valid_image(image_path.read_bytes())
        )

    except OSError:

        return False


# RSS 불러오기
rss_data = fetch_url(RSS_URL)

root = ET.fromstring(rss_data)

posts = []


# 최신 블로그 글 20개
for item in root.findall(".//item")[:MAX_POSTS]:

    title = unescape(
        item.findtext("title", "").strip()
    )

    link = item.findtext("link", "").strip()

    pub_date = item.findtext("pubDate", "").strip()

    description = item.findtext("description", "")

    post_id = get_post_id(link)

    local_image = ""

    if post_id:

        image_name = f"{post_id}.jpg"

        image_path = IMAGE_DIR / image_name

        relative_path = f"blog-images/{image_name}"


        # 1. 기존에 저장된 이미지 우선 사용
        if existing_image(image_path):

            local_image = relative_path

            print(f"기존 이미지 사용: {title}")


        else:

            # 2. RSS에서 이미지 찾기
            image_urls = extract_images(description)

            for image_url in image_urls:

                if download_image(image_url, image_path):

                    local_image = relative_path

                    print(f"RSS 이미지 저장: {title}")

                    break


            # 3. RSS에 이미지가 없으면 모바일 블로그 확인
            if not local_image:

                try:

                    mobile_url = (
                        f"https://m.blog.naver.com/"
                        f"{BLOG_ID}/{post_id}"
                    )

                    page_html = fetch_url(
                        mobile_url
                    ).decode(
                        "utf-8",
                        errors="replace"
                    )

                    image_urls = extract_images(page_html)

                    for image_url in image_urls:

                        if download_image(
                            image_url,
                            image_path
                        ):

                            local_image = relative_path

                            print(f"블로그 이미지 저장: {title}")

                            break

                except Exception as e:

                    print(f"블로그 페이지 수집 실패: {e}")


    if not local_image:

        print(f"이미지 없음: {title}")


    posts.append({

        "title": title,

        "link": link,

        "date": pub_date,

        "image": local_image

    })


# JSON 안전하게 저장
temp_output = OUTPUT_FILE.with_suffix(".tmp")

with open(
    temp_output,
    "w",
    encoding="utf-8"
) as f:

    json.dump(
        posts,
        f,
        ensure_ascii=False,
        indent=2
    )

os.replace(temp_output, OUTPUT_FILE)


image_count = sum(
    1 for post in posts if post["image"]
)

print("\n==============================")
print(f"블로그 글: {len(posts)}개")
print(f"이미지 연결: {image_count}개")
print("==============================")