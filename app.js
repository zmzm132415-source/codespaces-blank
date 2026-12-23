const now = Date.now();
const seedProblems = [
  { id: 1, cert: "정보처리기사", subject: "데이터베이스", question: "트랜잭션의 원자성에 대한 설명으로 옳은 것은?", wrong: "실행한 순서대로 결과가 나타난다", correct: "모두 수행되거나 모두 취소되어야 한다", memo: "원자성은 All or Nothing 개념", createdAt: now - 1000 * 60 * 30, nextReviewAt: now, streak: 0 },
  { id: 2, cert: "정보처리기사", subject: "소프트웨어설계", question: "결합도가 낮을수록 모듈의 독립성이 높아지는가?", wrong: "아니다", correct: "그렇다", memo: "결합도와 응집도 비교 암기", createdAt: now - 1000 * 60 * 60 * 3, nextReviewAt: now + 86400000, streak: 1 },
  { id: 3, cert: "정보처리기사", subject: "정보시스템운영", question: "교착상태 발생의 필요충분조건에 해당하지 않는 것은?", wrong: "상호 배제", correct: "우선순위", memo: "필요충분조건은 상호배제, 점유와 대기, 비선점, 순환대기", createdAt: now - 1000 * 60 * 60 * 20, nextReviewAt: now, streak: 0 },
];

function readStorage() {
  try {
    const stored = localStorage.getItem("wrong-notes");
    if (stored === null) return { problems: seedProblems, history: [] };
    const data = JSON.parse(stored);
    const savedProblems = Array.isArray(data) ? data : data.problems;
    if (!Array.isArray(savedProblems)) throw new Error("저장된 오답 데이터 형식이 올바르지 않습니다.");
    return {
      problems: savedProblems.map((problem) => ({
        ...problem,
        createdAt: Number(problem.createdAt) || Date.now(),
        nextReviewAt: Number(problem.nextReviewAt) || (problem.reviewed ? Date.now() + 86400000 : Number(problem.createdAt) || Date.now()),
        streak: Number(problem.streak) || 0,
      })),
      history: Array.isArray(data.history) ? data.history : [],
    };
  } catch (error) {
    console.error("오답노트를 불러오지 못했습니다.", error);
    return { problems: seedProblems, history: [], warning: "저장된 데이터를 불러오지 못해 예시 화면을 표시합니다." };
  }
}

const storedData = readStorage();
let problems = storedData.problems;
let history = storedData.history;
let currentFilter = "all";
let currentView = "dashboard";
let currentReviewId = null;

const $ = (selector) => document.querySelector(selector);
const list = $("#problem-list");
const reviewDialog = $("#review-dialog");

function save() {
  try {
    localStorage.setItem("wrong-notes", JSON.stringify({ problems, history }));
    return true;
  } catch (error) {
    console.error("오답노트를 저장하지 못했습니다.", error);
    showToast("저장하지 못했습니다. 브라우저 저장 공간을 확인해 주세요.");
    return false;
  }
}

function dayStart(timestamp) {
  const date = new Date(timestamp);
  date.setHours(0, 0, 0, 0);
  return date.getTime();
}

function dateLabel(timestamp) {
  const difference = Math.round((dayStart(Date.now()) - dayStart(timestamp)) / 86400000);
  if (difference === 0) return "오늘";
  if (difference === 1) return "어제";
  return new Intl.DateTimeFormat("ko-KR", { month: "numeric", day: "numeric" }).format(timestamp);
}

function formatToday() {
  const today = new Date();
  const days = ["일", "월", "화", "수", "목", "금", "토"];
  $("#today").textContent = `${today.getMonth() + 1}월 ${today.getDate()}일 ${days[today.getDay()]}요일`;
}

function updateStats() {
  const today = dayStart(Date.now());
  const todayHistory = history.filter((entry) => dayStart(entry.reviewedAt) === today);
  const correctCount = history.filter((entry) => entry.correct).length;
  const accuracy = history.length ? Math.round((correctCount / history.length) * 100) : 0;
  $("#total-count").textContent = problems.length;
  $("#review-count").textContent = problems.filter((problem) => problem.nextReviewAt <= Date.now()).length;
  $("#completed-count").textContent = todayHistory.length;
  $("#accuracy").textContent = `${accuracy}%`;
  $("#goal-current").textContent = todayHistory.length;
  const goal = 10;
  const percent = Math.min(100, Math.round((todayHistory.length / goal) * 100));
  $("#goal-percent").textContent = `${percent}%`;
  $("#goal-fill").style.width = `${percent}%`;

  const monday = new Date();
  monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  const week = Array.from({ length: 7 }, (_, index) => {
    const day = new Date(monday);
    day.setDate(monday.getDate() + index);
    const count = history.filter((entry) => dayStart(entry.reviewedAt) === day.getTime()).length;
    return { label: ["월", "화", "수", "목", "금", "토", "일"][index], count, today: day.getTime() === today };
  });
  const max = Math.max(1, ...week.map((day) => day.count));
  $(".week").innerHTML = week.map((day) => `
    <div class="day ${day.today ? "today" : ""}">
      <span>${day.label}</span><b class="bar" style="--h:${Math.max(4, Math.round((day.count / max) * 82))}px"></b>
      <strong>${day.count}</strong>
    </div>
  `).join("");
}

function visibleProblems() {
  let result = [...problems].sort((a, b) => b.createdAt - a.createdAt);
  if (currentFilter !== "all") {
    const targetDate = new Date();
    targetDate.setHours(0, 0, 0, 0);
    if (currentFilter === "어제") targetDate.setDate(targetDate.getDate() - 1);
    const targetDay = targetDate.getTime();
    result = result.filter((problem) => dayStart(problem.createdAt) === targetDay);
  }
  if (currentView === "review") result = result.filter((problem) => problem.nextReviewAt <= Date.now());
  if (currentView === "dashboard") result = result.slice(0, 5);
  return result;
}

function render() {
  const result = visibleProblems();
  if (!result.length) {
    const message = currentView === "review" ? "복습할 문제가 없습니다. 잘하고 있어요!" : "표시할 문제가 없습니다";
    list.innerHTML = `<div class="empty"><div><svg viewBox="0 0 24 24"><path d="M6 3h12a2 2 0 0 1 2 2v16l-8-4-8 4V5a2 2 0 0 1 2-2Z"/></svg><br>${message}</div></div>`;
  } else {
    list.innerHTML = result.map((problem) => {
      const due = problem.nextReviewAt <= Date.now();
      return `
        <article class="problem-item" data-id="${problem.id}">
          <div class="problem-badge">${escapeHtml(problem.cert.includes("기사") ? "기사" : "자격")}</div>
          <div class="problem-info">
            <div class="problem-meta"><span class="subject-tag">${escapeHtml(problem.subject)}</span><span>${dateLabel(problem.createdAt)}</span></div>
            <h3 title="${escapeHtml(problem.question)}">${escapeHtml(problem.question)}</h3>
          </div>
          <div class="problem-actions">
            <button class="review-button ${due ? "" : "done"}" data-action="review">${due ? "복습하기" : "다시 풀기"}</button>
            <button class="more-button" data-action="delete" aria-label="문제 삭제">
              <svg viewBox="0 0 24 24"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>
            </button>
          </div>
        </article>
      `;
    }).join("");
  }
  updateStats();
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"']/g, (char) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#039;" })[char]);
}

function showToast(message) {
  const toast = $("#toast");
  toast.textContent = message;
  toast.classList.add("show");
  clearTimeout(showToast.timer);
  showToast.timer = setTimeout(() => toast.classList.remove("show"), 2400);
}

function openReview(problem) {
  currentReviewId = problem.id;
  $("#review-context").textContent = `${problem.cert} · ${problem.subject}`;
  $("#review-subject").textContent = "이 문제를 풀어보세요";
  $("#review-question").textContent = problem.question;
  $("#review-wrong").textContent = problem.wrong;
  $("#review-correct").textContent = problem.correct;
  $("#review-memo").textContent = problem.memo || "등록된 메모가 없습니다.";
  $("#correct-answer").hidden = true;
  $("#review-actions").hidden = true;
  $("#reveal-answer").hidden = false;
  reviewDialog.showModal();
}

function recordReview(correct) {
  const problem = problems.find((item) => item.id === currentReviewId);
  if (!problem) return;
  const reviewedAt = Date.now();
  history.push({ problemId: problem.id, reviewedAt, correct });
  if (correct) {
    const intervals = [1, 3, 7, 14, 30];
    problem.streak = (problem.streak || 0) + 1;
    problem.nextReviewAt = reviewedAt + intervals[Math.min(problem.streak - 1, intervals.length - 1)] * 86400000;
  } else {
    problem.streak = 0;
    problem.nextReviewAt = reviewedAt + 3600000;
  }
  const saved = save();
  reviewDialog.close();
  render();
  if (saved) showToast(correct ? "복습 완료! 다음 복습 일정을 잡았어요." : "한 시간 뒤 다시 복습할게요.");
}

formatToday();
render();
if (storedData.warning) showToast(storedData.warning);

$("#open-add").addEventListener("click", () => $("#add-dialog").showModal());
$("#close-dialog").addEventListener("click", () => $("#add-dialog").close());
$("#cancel-dialog").addEventListener("click", () => $("#add-dialog").close());
$("#close-review").addEventListener("click", () => reviewDialog.close());

$("#problem-form").addEventListener("submit", (event) => {
  event.preventDefault();
  const form = event.currentTarget;
  const data = new FormData(form);
  problems.unshift({
    id: Date.now(),
    cert: data.get("cert").trim(),
    subject: data.get("subject").trim(),
    question: data.get("question").trim(),
    wrong: data.get("wrongAnswer").trim(),
    correct: data.get("correctAnswer").trim(),
    memo: data.get("memo").trim(),
    createdAt: Date.now(),
    nextReviewAt: Date.now(),
    streak: 0,
  });
  const saved = save();
  form.reset();
  $("#add-dialog").close();
  render();
  if (saved) showToast("새 오답 문제가 저장되었습니다");
});

$("#filter-button").addEventListener("click", () => $("#filter-row").classList.toggle("open"));
document.querySelectorAll(".filter-chip").forEach((chip) => {
  chip.addEventListener("click", () => {
    document.querySelectorAll(".filter-chip").forEach((item) => item.classList.remove("active"));
    chip.classList.add("active");
    currentFilter = chip.dataset.filter;
    render();
  });
});

document.querySelectorAll(".nav-item").forEach((item) => {
  item.addEventListener("click", () => {
    document.querySelectorAll(".nav-item").forEach((nav) => nav.classList.remove("active"));
    item.classList.add("active");
    currentView = item.dataset.view;
    $("#page-title").textContent = item.textContent.trim();
    $("#list-title").textContent = currentView === "review" ? "복습할 문제" : currentView === "all" ? "전체 오답 문제" : "최근 틀린 문제";
    $("#list-subtitle").textContent = currentView === "review" ? "복습 일정이 된 문제를 풀어보세요" : currentView === "all" ? "기록한 오답을 확인하고 다시 풀어보세요" : "최근 기록한 오답을 확인하세요";
    render();
  });
});

list.addEventListener("click", (event) => {
  const action = event.target.closest("[data-action]");
  if (!action) return;
  const item = action.closest(".problem-item");
  const problem = problems.find((entry) => entry.id === Number(item.dataset.id));
  if (!problem) return;
  if (action.dataset.action === "review") {
    openReview(problem);
  } else if (action.dataset.action === "delete" && window.confirm("이 오답 문제를 삭제할까요?")) {
    problems = problems.filter((entry) => entry.id !== problem.id);
    const saved = save();
    render();
    if (saved) showToast("문제가 삭제되었습니다");
  }
});

$("#reveal-answer").addEventListener("click", () => {
  $("#correct-answer").hidden = false;
  $("#review-actions").hidden = false;
  $("#reveal-answer").hidden = true;
});
$("#mark-again").addEventListener("click", () => recordReview(false));
$("#mark-known").addEventListener("click", () => recordReview(true));
