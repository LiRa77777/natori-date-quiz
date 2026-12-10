const ACCOUNT = "sana_natori";
const QUESTION_COUNT = 10;

const startScreen = document.getElementById("start-screen");
const quizScreen = document.getElementById("quiz-screen");
const resultScreen = document.getElementById("result-screen");
const startButton = document.getElementById("start-button");
const retryButton = document.getElementById("retry-button");
const shareXButton = document.getElementById("share-x-button");
const nextButton = document.getElementById("next-button");

let eligiblePosts = [];
let questions = [];
let questionIndex = 0;
let correctCount = 0;
let answered = false;

function toLocalDateString(date) {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  return `${y}-${m}-${d}`;
}
function parseDate(value) {
  // YYYY-MM-DDをローカル日付として扱い、UTC変換による日付ずれを防ぐ
  const [y, m, d] = value.split("-").map(Number);
  return new Date(y, m - 1, d);
}
function formatDate(value) {
  const date = parseDate(value);
  return `${date.getFullYear()}年${date.getMonth() + 1}月${date.getDate()}日`;
}
function getPeriod() {
  const today = new Date();
  const end = new Date(today.getFullYear(), today.getMonth(), today.getDate() - 1);
  const start = new Date(2022, 5, 1);
  return { start: toLocalDateString(start), end: toLocalDateString(end) };
}
function shuffle(items) {
  const result = [...items];
  for (let i = result.length - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [result[i], result[j]] = [result[j], result[i]];
  }
  return result;
}
function allPeriodDates(start, end) {
  const dates = [];
  const cursor = parseDate(start);
  const last = parseDate(end);
  while (cursor <= last) {
    dates.push(toLocalDateString(cursor));
    cursor.setDate(cursor.getDate() + 1);
  }
  return dates;
}
function normalizePost(post) {
  return {
    ...post,
    date: String(post.date || "").slice(0, 10),
    imageUrl: String(post.imageUrl || "").trim(),
    postUrl: String(post.postUrl || "").trim()
  };
}
function isMp4Url(value) {
  try {
    const url = new URL(value);
    return url.pathname.toLowerCase().endsWith(".mp4")
      || url.searchParams.get("format")?.toLowerCase() === "mp4";
  } catch {
    return false;
  }
}

function isValidHttpUrl(value) {
  try {
    const url = new URL(value);
    return url.protocol === "https:" || url.protocol === "http:";
  } catch {
    return false;
  }
}

async function loadPosts() {
  const period = getPeriod();
  document.getElementById("period-label").textContent =
    `対象期間：${formatDate(period.start)} ～ ${formatDate(period.end)}`;

  try {
    const response = await fetch(`posts.json?v=${Date.now()}`, { cache: "no-store" });
    if (!response.ok) throw new Error(`問題データの読み込みに失敗しました。`);
    const data = await response.json();
    if (!Array.isArray(data)) throw new Error("問題データに不具合があります。");

    eligiblePosts = data.map(normalizePost).filter(post => {
      const dateOK = /^\d{4}-\d{2}-\d{2}$/.test(post.date)
        && post.date >= period.start && post.date <= period.end;
      const imageOK = isValidHttpUrl(post.imageUrl);
      const accountOK = !post.account || post.account.replace(/^@/, "") === ACCOUNT;
      return dateOK && imageOK && accountOK;
    });

    const status = document.getElementById("data-status");
    if (eligiblePosts.length >= QUESTION_COUNT) {
      status.textContent = ``;
      startButton.disabled = false;
    } else {
      status.textContent = `期間指定エラーです。作者Xまでご連絡ください。`;
      startButton.disabled = true;
    }
  } catch (error) {
    document.getElementById("data-status").textContent =
      `不明なエラー。作者Xまでご連絡ください。`;
  }
}

function makeQuestions() {
  const period = getPeriod();
  const periodDates = allPeriodDates(period.start, period.end);
  const selectedPosts = shuffle(eligiblePosts).slice(0, QUESTION_COUNT);

  return selectedPosts.map(post => {
    const distractors = shuffle(periodDates.filter(date => date !== post.date)).slice(0, 3);
    const choices = shuffle([post.date, ...distractors]);
    return { post, choices, answer: post.date };
  });
}

function startGame() {
  questions = makeQuestions();
  questionIndex = 0;
  correctCount = 0;
  startScreen.classList.add("hidden");
  resultScreen.classList.add("hidden");
  quizScreen.classList.remove("hidden");
  showQuestion();
}
function showQuestion() {
  answered = false;
  const question = questions[questionIndex];
  document.getElementById("question-number").textContent =
    `第${questionIndex + 1}問 / ${QUESTION_COUNT}問`;
  document.getElementById("score-label").textContent = `正解 ${correctCount}`;
  document.getElementById("progress-bar").style.width =
    `${((questionIndex + 1) / QUESTION_COUNT) * 100}%`;

  const image = document.getElementById("quiz-image");
  const video = document.getElementById("quiz-video");
  const mediaError = document.getElementById("image-error");
  const mediaUrl = question.post.imageUrl;
  const isMp4 = isMp4Url(mediaUrl);

  // 前の問題のメディアとイベントをリセット
  image.onerror = null;
  video.onerror = null;
  video.pause();
  video.removeAttribute("src");
  video.load();
  image.removeAttribute("src");

  image.classList.add("hidden");
  video.classList.add("hidden");
  mediaError.classList.add("hidden");

  if (isMp4) {
    video.onerror = () => {
      video.classList.add("hidden");
      mediaError.classList.remove("hidden");
    };
    video.src = mediaUrl;
    video.classList.remove("hidden");
    video.load();
    // muted + playsinline により、対応ブラウザでは自動再生・ループ再生
    video.play().catch(() => {
      // ブラウザが自動再生を拒否した場合も、動画自体は表示する
    });
  } else {
    image.onerror = () => {
      image.classList.add("hidden");
      mediaError.classList.remove("hidden");
    };
    image.src = mediaUrl;
    image.alt = `第${questionIndex + 1}問の投稿画像`;
    image.classList.remove("hidden");
  }

  // 回答するまでは元ポストのリンクを無効化
  const sourceLink = document.getElementById("source-link");

  sourceLink.removeAttribute("href");
  sourceLink.classList.add("hidden");
  sourceLink.setAttribute("aria-disabled", "true");
  sourceLink.removeAttribute("target");

  const choices = document.getElementById("choices");
  choices.replaceChildren();
  question.choices.forEach((date, index) => {
    const button = document.createElement("button");
    button.className = "choice";
    button.type = "button";
    button.textContent = `${["A", "B", "C", "D"][index]}　${formatDate(date)}`;
    button.addEventListener("click", () => selectAnswer(date, button));
    choices.appendChild(button);
  });
  document.getElementById("answer-feedback").textContent = "";
  nextButton.disabled = true;
  nextButton.textContent = questionIndex === QUESTION_COUNT - 1 ? "結果を見る" : "次の問題へ";
}
function selectAnswer(selectedDate, selectedButton) {
  if (answered) return;
  answered = true;
  const question = questions[questionIndex];
  const correct = selectedDate === question.answer;
  if (correct) correctCount++;

  [...document.querySelectorAll(".choice")].forEach(button => {
    button.disabled = true;
    const buttonDate = button.textContent.slice(3);
    if (buttonDate === formatDate(question.answer)) button.classList.add("correct");
  });
  if (!correct) selectedButton.classList.add("incorrect");

  document.getElementById("answer-feedback").textContent = correct
    ? "正解！"
    : `残念！ 正解は ${formatDate(question.answer)} でした。`;
  document.getElementById("score-label").textContent = `正解 ${correctCount}`;
  nextButton.disabled = false;

  // 回答後に元ポストのリンクを有効化
  const sourceLink = document.getElementById("source-link");

  if (isValidHttpUrl(question.post.postUrl)) {
    sourceLink.href = question.post.postUrl;
    sourceLink.target = "_blank";
    sourceLink.rel = "noopener noreferrer";
    sourceLink.removeAttribute("aria-disabled");
    sourceLink.classList.remove("hidden");
  }
}
function showResult() {
  quizScreen.classList.add("hidden");
  resultScreen.classList.remove("hidden");
  document.getElementById("final-score").textContent = correctCount;
  const messages = [
    [0, 2, "称号：おはツイビギナー"],
    [3, 5, "称号：おはツイ中級者"],
    [6, 7, "称号：おはツイ上級者"],
    [8, 9, "称号：おはツイマスター"],
    [10, 10, "称号：おはツイの覇者"]
  ];
  const message = messages.find(([min, max]) => correctCount >= min && correctCount <= max)[2];
  document.getElementById("result-message").textContent = message;
}
function shareResultOnX() {
  const message = document.getElementById("result-message").textContent.trim();
  const scoreText = `結果：${correctCount}問 / ${QUESTION_COUNT}問正解！`;
  const gameUrl = new URL(window.location.href);
  gameUrl.hash = "";

  const postText = [
    "おはツイ投稿日当てクイズ",
    scoreText,
    message,
    "\n"
  ].join("\n");

  const intentUrl = new URL("https://twitter.com/intent/tweet");
  intentUrl.searchParams.set("text", postText);
  intentUrl.searchParams.set("url", gameUrl.toString());

  window.open(intentUrl.toString(), "_blank", "noopener,noreferrer");
}

shareXButton.addEventListener("click", shareResultOnX);

startButton.addEventListener("click", startGame);
nextButton.addEventListener("click", () => {
  if (!answered) return;
  if (questionIndex === QUESTION_COUNT - 1) showResult();
  else {
    questionIndex++;
    showQuestion();
  }
});
retryButton.addEventListener("click", () => {
  resultScreen.classList.add("hidden");
  startScreen.classList.remove("hidden");
  loadPosts();
});

loadPosts();
