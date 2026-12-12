# 싱그로운 레시피 — 배포 안내

직원은 **링크 + 매장 비밀번호**만으로 레시피를 보고 계량할 수 있고,
레시피 추가·수정·삭제, 재료 가격, 원가, 종이 사진 읽기는 **사장님 비밀번호**로만 됩니다.

처음 한 번만 아래를 따라 하면 됩니다 (약 20분). 모두 무료로 시작할 수 있어요.
사진 읽기만 쓴 만큼 Claude API 요금이 나옵니다 (사진 한 장에 대략 몇 원~십몇 원).

---

## 준비물 (계정 3개)
1. **GitHub** 계정 — 이미 있으시면 그대로 사용
2. **Vercel** 계정 — https://vercel.com 에서 "Continue with GitHub"으로 가입
3. **Anthropic Console** 계정 — https://console.anthropic.com (사진 읽기용 API 키 발급, 결제수단 등록 필요)

---

## 1단계. GitHub에 올리기
1. GitHub에서 새 저장소(Repository)를 만듭니다. 이름 예: `singgrown-recipe`, **Private** 선택.
2. 이 폴더의 파일을 전부 올립니다. (웹에서 "uploading an existing file" → 압축 푼 파일들을 끌어다 놓기 → Commit)
   - `api` 폴더도 폴더째 올려야 합니다.

## 2단계. Vercel에 연결
1. Vercel 대시보드 → **Add New… → Project** → 방금 만든 저장소 **Import**.
2. Framework Preset은 **Other** 그대로 두고, 아직 **Deploy는 누르지 말고** 3단계로.
   (이미 눌렀어도 괜찮아요. 3·4단계 후 다시 배포하면 됩니다.)

## 3단계. 저장소(데이터베이스) 연결
1. Vercel 프로젝트 → **Storage** 탭 → **Create Database** (또는 Marketplace) → **Upstash for Redis** 선택.
2. 무료(Free) 플랜, 지역은 **Tokyo** 또는 **Seoul**에 가까운 곳 → Create.
3. 이 프로젝트에 **Connect** 하면 주소와 열쇠(`KV_REST_API_URL`, `KV_REST_API_TOKEN`)가 자동으로 들어갑니다.

## 4단계. 비밀번호와 API 키 넣기
Vercel 프로젝트 → **Settings → Environment Variables** 에 아래 4개를 추가합니다.

| 이름 | 값 | 설명 |
|---|---|---|
| `OWNER_PIN` | 예: `20251212` | **사장님 비밀번호**. 직원에게 알려주지 마세요. 8자리 이상 추천 |
| `STAFF_PIN` | 예: `1004` | **직원 비밀번호**. 매장 직원들과 공유 |
| `SESSION_SECRET` | 아무 긴 영어+숫자 조합 (30자 이상) | 로그인 보안용. 아무도 알 필요 없음 |
| `ANTHROPIC_API_KEY` | `sk-ant-...` | Anthropic Console → API Keys → Create Key |

선택 항목:
| 이름 | 기본값 | 설명 |
|---|---|---|
| `PHOTO_DAILY_LIMIT` | `60` | 하루 사진 읽기 최대 횟수 (요금 폭탄 방지) |
| `CLAUDE_MODEL` | `claude-sonnet-5-5` | 사진 읽기에 쓰는 모델 |

## 5단계. 배포
- **Deployments** 탭 → 맨 위 배포의 `⋯` → **Redeploy** (또는 처음이면 Deploy).
- 끝나면 `https://singgrown-recipe.vercel.app` 같은 주소가 생깁니다.
- 처음 열면 기존 레시피 15개가 자동으로 들어가 있어요.

---

## 직원에게 알려줄 것
1. 주소 링크
2. 직원 비밀번호 (`STAFF_PIN`)
3. 휴대폰 홈 화면에 추가하기
   - 아이폰(사파리): 공유 버튼 → **홈 화면에 추가**
   - 안드로이드(크롬): 메뉴(⋮) → **홈 화면에 추가**

직원 화면에서는 레시피 보기, 양 계산, 계량 체크만 됩니다.
가격·원가·수정 버튼은 보이지 않아요.

## 자주 있는 일
- **직원이 그만뒀어요** → Vercel에서 `STAFF_PIN`을 바꾸고 Redeploy. 기존 직원들은 모두 자동 로그아웃되고, 새 비밀번호로 다시 들어오면 됩니다.
- **사장님 비밀번호가 새어 나간 것 같아요** → `OWNER_PIN`을 바꾸고 Redeploy.
- **"저장소가 연결되지 않았어요"가 떠요** → 3단계(Upstash 연결) 확인 후 Redeploy.
- **"사진 읽기 설정이 안 됐어요"가 떠요** → 4단계 `ANTHROPIC_API_KEY` 확인, Console에 결제수단이 등록됐는지 확인.
- **비밀번호를 10번 틀렸어요** → 10분 뒤에 다시 시도할 수 있어요.

## 파일 구성
```
index.html        화면 전체
icon.png          홈 화면 아이콘
manifest.json     홈 화면 앱 설정
api/login.js      비밀번호 확인
api/data.js       레시피·가격 불러오기 (처음 한 번 기존 레시피 자동 입력)
api/recipe.js     레시피 저장·삭제 (사장님만)
api/price.js      재료 가격 저장 (사장님만)
api/read-photo.js 종이 레시피 사진 읽기 (사장님만)
api/_lib.js       공통 도구
api/_seed.js      처음에 넣을 기존 레시피
```
