'use strict';

const state = {
  csrfToken: '',
  user: null,
  guestMode: false,
  offlineMode: false,
  offlineCourses: [],
  dashboard: null,
  courses: [],
  selectedCourse: null,
  selectedLesson: null,
  activeProject: null,
  activeFilter: 'all',
  projectSort: 'recent',
  catalogRequest: 0,
  toastTimer: null,
  savingPosition: false,
};

const $ = (selector, root = document) => root.querySelector(selector);
const $$ = (selector, root = document) => [...root.querySelectorAll(selector)];
const navButtons = $$('[data-view]');
const views = $$('.view-panel');
const toast = $('#toast');
const viewTitles = {
  home: 'Dashboard',
  learn: 'Explore courses',
  paths: 'Learning paths',
  saved: 'Saved courses',
  projects: 'Projects',
  portfolio: 'My portfolio',
  course: 'Course details',
  lesson: 'Lesson',
  'public-portfolio': 'Learner portfolio',
};

const COURSE_SOURCE_LINKS = {
  'html-css-foundations': 'https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Structuring_content',
  'javascript-for-beginners': 'https://developer.mozilla.org/en-US/docs/Learn_web_development/Core/Scripting',
  'python-problem-solving': 'https://docs.python.org/3/tutorial/',
  'data-thinking-python': 'https://www.kaggle.com/learn/intro-to-programming',
  'designing-for-the-web': 'https://www.w3.org/WAI/fundamentals/accessibility-intro/',
  'ai-concepts-clearly': 'https://developers.google.com/machine-learning/crash-course',
  'git-github-collaboration': 'https://docs.github.com/en/get-started',
  'sql-data-essentials': 'https://www.sqlite.org/lang.html',
  'typescript-for-web-apps': 'https://www.typescriptlang.org/docs/',
};
const COURSE_IMAGE_ALT = {
  'html-css-foundations': 'A learner building a semantic web page in a browser.',
  'javascript-for-beginners': 'A learner exploring JavaScript code and interactive steps.',
  'python-problem-solving': 'A learner practicing Python in a terminal beside a task list.',
  'data-thinking-python': 'A learner studying a chart and data trends.',
  'designing-for-the-web': 'A designer reviewing a web layout and keyboard focus.',
  'ai-concepts-clearly': 'A learner reviewing how examples pass through an AI model into a prediction.',
  'git-github-collaboration': 'A learner comparing Git branches and a pull request.',
  'sql-data-essentials': 'A learner reviewing database rows, joins, and a data table.',
  'typescript-for-web-apps': 'A learner checking typed TypeScript code beside a web application.',
};

function element(tagName, className = '', text = '') {
  const item = document.createElement(tagName);
  if (className) item.className = className;
  if (text !== '') item.textContent = text;
  return item;
}

function courseImage(course, className, decorative = false) {
  const image = element('img', className);
  image.src = `./images/${encodeURIComponent(course.slug)}.svg`;
  image.alt = decorative ? '' : COURSE_IMAGE_ALT[course.slug] || `${course.title} course illustration`;
  image.loading = 'lazy';
  image.decoding = 'async';
  return image;
}

async function beginProjectSubmission() {
  try {
    const { projects } = await api('/api/me/projects');
    const project = projects.find((item) => item.enrolled);
    showView('projects');
    if (project) openSubmission(project.id);
    else notify('Enroll in a course before submitting a project.');
  } catch (error) {
    notify(error.message);
  }
}

function setText(target, text) {
  if (target) target.textContent = text;
}

function notify(message) {
  toast.textContent = message;
  toast.classList.add('show');
  window.clearTimeout(state.toastTimer);
  state.toastTimer = window.setTimeout(() => toast.classList.remove('show'), 3000);
}

function updateCsrf(token) {
  if (typeof token === 'string' && token.length === 43) state.csrfToken = token;
}

function usesLocalLearning() {
  return state.guestMode || state.offlineMode;
}

function localLearningData() {
  return state.guestMode ? LearnBuildOfflineAuth.guestLearningData() : LearnBuildOfflineAuth.learningData();
}

function videoSearchUrl(query) {
  const url = new URL('https://www.youtube.com/results');
  url.searchParams.set('search_query', query);
  return url.href;
}

async function api(url, options = {}) {
  if (state.offlineMode) {
    const error = new Error('This feature needs the database connection and is unavailable offline.');
    error.code = 'OFFLINE_UNAVAILABLE';
    throw error;
  }
  const method = options.method || 'GET';
  const headers = new Headers(options.headers || {});
  if (options.body !== undefined) headers.set('Content-Type', 'application/json');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    if (!state.csrfToken) throw new Error('Your secure session is not ready. Refresh and try again.');
    headers.set('X-CSRF-Token', state.csrfToken);
  }
  const response = await fetch(url, {
    method,
    headers,
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
    credentials: 'same-origin',
    cache: 'no-store',
  });
  let payload;
  try {
    payload = await response.json();
  } catch {
    throw new Error('The server returned an invalid response.');
  }
  if (!response.ok) {
    const error = new Error(payload?.error?.message || 'The request could not be completed.');
    error.status = response.status;
    error.code = payload?.error?.code;
    if (response.status === 401 && state.user) showAuth();
    throw error;
  }
  if (payload.csrfToken) updateCsrf(payload.csrfToken);
  return payload;
}

function showAuth(message = '') {
  setAuthMode('login');
  $('#auth-screen').hidden = false;
  $('.app-shell').inert = true;
  $('#auth-error').textContent = message;
  $('#auth-form [name="email"]').focus();
}

function hideAuth() {
  $('#auth-screen').hidden = true;
  $('.app-shell').inert = false;
}

function setAuthMode(mode) {
  const isSignup = mode === 'signup';
  $('#auth-title').textContent = isSignup ? 'Create your account' : 'Welcome to LearnBuild';
  $('#auth-description').textContent = state.offlineMode
    ? 'This offline account is stored in this browser only and is separate from server accounts.'
    : isSignup
      ? 'Save your progress and build a portfolio as you learn.'
      : 'Sign in to save your progress and keep building.';
  $('#display-name-field').hidden = !isSignup;
  $('#display-name-field input').required = isSignup;
  $('#auth-form [name="password"]').autocomplete = isSignup ? 'new-password' : 'current-password';
  $('#auth-form .auth-submit').textContent = isSignup ? 'Create account' : 'Sign in';
  $('#auth-toggle-message').textContent = isSignup ? 'Already have an account?' : 'New to LearnBuild?';
  $('#auth-toggle').textContent = isSignup ? 'Sign in' : 'Create an account';
  $('#auth-error').textContent = '';
  $('#auth-form').dataset.mode = mode;
}

function showView(name) {
  if (state.selectedLesson && name !== 'lesson') void saveLessonProgress();
  const target = $(`#view-${name}`);
  if (!target) return;
  views.forEach((view) => {
    const active = view === target;
    view.hidden = !active;
    view.classList.toggle('active', active);
  });
  navButtons.forEach((button) => {
    const active = button.dataset.view === name;
    button.classList.toggle('active', active);
    if (active) button.setAttribute('aria-current', 'page');
    else button.removeAttribute('aria-current');
  });
  $('#breadcrumb-current').textContent = viewTitles[name] || 'LearnBuild';
  window.scrollTo({ top: 0, behavior: 'smooth' });
  if (name === 'learn') void loadCatalog();
  if (name === 'paths') void loadPaths();
  if (name === 'saved') void loadSaved();
  if (name === 'projects') void loadProjects();
  if (name === 'portfolio') void loadPortfolio();
}

function prettyDate() {
  $('#today-date').textContent = new Intl.DateTimeFormat(undefined, {
    weekday: 'long', month: 'long', day: 'numeric',
  }).format(new Date()).toUpperCase();
}

function updateIdentity(user) {
  state.user = user;
  const displayName = user.displayName || user.display_name || 'Learner';
  const initials = displayName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  const hour = new Date().getHours();
  const greeting = hour < 12 ? 'Good morning' : hour < 18 ? 'Good afternoon' : 'Good evening';
  setText($('#welcome-title'), `${greeting}, ${displayName}`);
  $$('.profile-copy strong').forEach((item) => setText(item, displayName));
  $$('.avatar-small, .avatar-top').forEach((item) => setText(item, initials));
  $('.avatar-top').setAttribute('aria-label', `Open ${displayName}’s portfolio`);
  setText($('.help-card strong'), `Keep going, ${displayName.split(/\s+/)[0]}.`);
  setText($('.profile-copy small'), state.guestMode ? 'Guest learner' : state.offlineMode ? 'Offline browser account' : 'Student account');
  $('#account-action').hidden = !state.guestMode;
  setText($('.learning-shortcut strong'), state.dashboard?.courses?.[0]?.title || 'Choose a course');
  setText($('.learning-shortcut small'), state.dashboard?.courses?.[0]
    ? `${state.dashboard.courses[0].completed_lessons || 0} of ${state.dashboard.courses[0].lesson_count || 0} lessons`
    : 'Your next step is waiting');
}

function updateDashboard(dashboard) {
  state.dashboard = dashboard;
  updateIdentity(dashboard.user);
  const cards = $$('.stat-card', $('#view-home'));
  const totalLessons = dashboard.courses.reduce((total, course) => total + course.lesson_count, 0);
  const minutes = dashboard.stats.minutesLearned || 0;
  const timeValue = cards[0]?.querySelector('.stat-value');
  if (timeValue) {
    timeValue.replaceChildren(document.createTextNode((minutes / 60).toFixed(1)), element('span', '', ' hrs'));
  }
  const lessonsValue = cards[1]?.querySelector('.stat-value');
  if (lessonsValue) {
    lessonsValue.replaceChildren(document.createTextNode(String(dashboard.stats.lessonsCompleted)), element('span', '', ` / ${totalLessons}`));
  }
  const overallProgress = totalLessons ? Math.round((dashboard.stats.lessonsCompleted / totalLessons) * 100) : 0;
  const progressRing = cards[1]?.querySelector('.stat-ring');
  if (progressRing) {
    progressRing.style.background = `conic-gradient(#a58fe0 ${overallProgress}%, #f0edf7 ${overallProgress}% 100%)`;
    progressRing.setAttribute('aria-label', `${overallProgress} percent complete`);
    setText(progressRing.querySelector('span'), `${overallProgress}%`);
  }
  const savedValue = cards[2]?.querySelector('.stat-value');
  if (savedValue) savedValue.replaceChildren(document.createTextNode(String(dashboard.stats.savedCount)), element('span', '', ' items'));
  setText(cards[1]?.querySelector('.stat-note'), `Across ${dashboard.courses.length} courses`);
  setText(cards[0]?.querySelector('.stat-note'), 'From completed lessons');
  setText($('.nav-count'), String(dashboard.stats.projectCount));
  renderActivity(dashboard.activityDays);
  const activeCourse = dashboard.courses.find((course) => course.completed_lessons < course.lesson_count)
    || dashboard.courses[0];
  if (activeCourse) {
    setText($('#feature-title'), activeCourse.title);
    $('.feature-copy p').textContent = activeCourse.description;
    $('.feature-tag').lastChild.textContent = ` YOUR LEARNING PATH`;
    const meta = $$('.feature-meta span');
    if (meta[0]) meta[0].lastChild.textContent = ` ${Math.round(activeCourse.estimatedMinutes / 60 * 10) / 10} hours`;
    if (meta[1]) meta[1].lastChild.textContent = ` ${activeCourse.level}`;
    const percent = activeCourse.progress || 0;
    setText($('#path-progress'), String(percent));
    $('#path-progress-bar').style.width = `${percent}%`;
    setText($('.progress-foot'), `${activeCourse.completed_lessons} of ${activeCourse.lesson_count} lessons completed`);
    $('.feature-tag').lastChild.textContent = ` ${activeCourse.title.toUpperCase()}`;
    $('.feature-copy .button').dataset.courseSlug = activeCourse.slug;
  } else {
    setText($('#feature-title'), 'Choose your first course');
    $('.feature-copy p').textContent = 'Start with a practical path, read clear explanations, complete short exercises, and build confidence one lesson at a time.';
    $('.feature-tag').lastChild.textContent = ' YOUR NEXT STEP';
    setText($('#path-progress'), '0');
    $('#path-progress-bar').style.width = '0%';
    setText($('.progress-foot'), 'No lessons completed yet');
    $('.feature-copy .button').removeAttribute('data-course-slug');
  }
  renderDashboardCourses(dashboard.courses);
}

function renderActivity(days) {
  const max = Math.max(1, ...days.map((day) => day.count));
  const miniChart = $('.mini-chart');
  miniChart.replaceChildren();
  days.forEach((day) => {
    const bar = element('i');
    bar.style.height = `${day.count ? Math.max(18, Math.round(day.count / max * 100)) : 8}%`;
    bar.title = `${day.count} lesson updates`;
    miniChart.append(bar);
  });
  const count = days.filter((day) => day.count > 0).length;
  const active = $('.week-summary > strong');
  active.replaceChildren(document.createTextNode(String(count)), element('span', '', ' days active'));
  setText($('.week-goal b'), `${count}/5`);
  const bars = $('#week-bars');
  bars.replaceChildren();
  days.forEach((day) => {
    const column = element('div');
    const bar = element('span', `bar${day.day === new Date().toISOString().slice(0, 10) ? ' bar-today' : ''}`);
    bar.style.height = `${day.count ? Math.max(18, Math.round(day.count / max * 82)) : 12}%`;
    bar.title = `${day.count} lesson updates`;
    const label = element('small', '', new Date(`${day.day}T00:00:00Z`).toLocaleDateString(undefined, { weekday: 'narrow', timeZone: 'UTC' }));
    column.append(bar, label);
    bars.append(column);
  });
  setText($('.activity-foot'), count ? 'You’re building a nice rhythm.' : 'Complete a lesson to start tracking activity.');
  $('.activity-foot').prepend(element('span', 'activity-dot'));
}

function renderDashboardCourses(courses) {
  const list = $('.course-list');
  list.replaceChildren();
  if (!courses.length) {
    const empty = element('div', 'course-row');
    const copy = element('div', 'course-info');
    copy.append(element('h3', '', 'Your learning starts here'), element('p', '', 'Choose a course to see it on your dashboard.'));
    const button = element('button', 'course-continue', 'Explore courses →');
    button.type = 'button';
    button.dataset.viewLink = 'learn';
    empty.append(copy, button);
    list.append(empty);
    return;
  }
  courses.slice(0, 3).forEach((course) => {
    const row = element('article', 'course-row');
    const thumb = element('div', `course-thumb ${course.category === 'web' ? 'thumb-web' : course.category === 'data' ? 'thumb-peach' : 'thumb-js'}`);
    thumb.setAttribute('aria-hidden', 'true');
    thumb.append(courseImage(course, 'course-thumb-image', true));
    const info = element('div', 'course-info');
    info.append(element('span', 'course-category', course.category.toUpperCase()), element('h3', '', course.title));
    const progressLine = element('div', 'course-progress-line');
    const track = element('div', 'progress-track');
    const fill = element('span', course.category === 'programming' ? 'progress-purple' : '');
    fill.style.width = `${course.progress}%`;
    track.append(fill);
    progressLine.append(track, element('span', '', `${course.completed_lessons}/${course.lesson_count} lessons`));
    info.append(progressLine);
    const button = element('button', 'course-continue', 'Continue →');
    button.type = 'button';
    button.dataset.courseSlug = course.slug;
    button.setAttribute('aria-label', `Continue ${course.title}`);
    row.append(thumb, info, button);
    list.append(row);
  });
}

function renderCatalog(courses) {
  state.courses = courses;
  const grid = $('#catalog-grid');
  grid.replaceChildren();
  const covers = { web: 'cover-green', programming: 'cover-lilac', data: 'cover-peach' };
  courses.forEach((course) => {
    const card = element('article', 'catalog-card');
    const cover = element('div', `catalog-cover ${covers[course.category] || 'cover-blue'}`);
    cover.append(courseImage(course, 'catalog-cover-image'));
    cover.append(element('span', 'cover-label', course.category.toUpperCase()));
    const content = element('div', 'catalog-content');
    const meta = element('div', 'catalog-meta');
    meta.append(element('span', '', course.category.toUpperCase()));
    const bookmark = element('button', 'bookmark-button', course.bookmarked ? '♥' : '♡');
    bookmark.type = 'button';
    bookmark.dataset.bookmarkId = course.id;
    bookmark.setAttribute('aria-label', `${course.bookmarked ? 'Remove bookmark for' : 'Save'} ${course.title}`);
    bookmark.setAttribute('aria-pressed', String(course.bookmarked));
    meta.append(bookmark);
    content.append(meta, element('h2', '', course.title), element('p', '', course.description));
    const footer = element('div', 'catalog-footer');
    footer.append(element('span', '', `◷  ${Math.round(course.estimatedMinutes / 60 * 10) / 10} hours`));
    footer.append(element('span', `level-pill${course.level === 'Intermediate' ? ' level-intermediate' : ''}`, course.level));
    const action = element('button', 'button button-dark catalog-cta', course.enrolled ? 'Continue learning →' : 'Start learning →');
    action.type = 'button';
    action.dataset.courseSlug = course.slug;
    content.append(footer, action);
    card.append(cover, content);
    grid.append(card);
  });
  const count = $('[data-filter="all"] span');
  if (count) count.textContent = String(courses.length);
  $('#empty-state').hidden = courses.length > 0;
}

async function loadCatalog() {
  const requestId = ++state.catalogRequest;
  if (usesLocalLearning()) {
    const search = $('#global-search').value.trim().toLowerCase();
    const level = $('#level-filter').value;
    renderCatalog(state.offlineCourses.filter((course) => (
      (state.activeFilter === 'all' || course.category === state.activeFilter)
      && (level === 'all' || course.level === level)
      && (!search || `${course.title} ${course.description} ${course.category}`.toLowerCase().includes(search))
    )));
    return;
  }
  const params = new URLSearchParams();
  const search = $('#global-search').value.trim();
  const level = $('#level-filter').value;
  if (search) params.set('search', search);
  if (state.activeFilter !== 'all') params.set('category', state.activeFilter);
  if (level !== 'all') params.set('level', level);
  try {
    const result = await api(`/api/courses?${params}`);
    if (requestId === state.catalogRequest) renderCatalog(result.courses);
  } catch (error) {
    notify(error.message);
  }
}

async function loadPaths() {
  if (usesLocalLearning()) {
    const groups = [
      { title: 'Build for the web', category: 'web' },
      { title: 'Explore programming and data', category: 'programming' },
    ];
    const grid = $('#paths-grid');
    grid.replaceChildren();
    groups.forEach((group, index) => {
      const courses = state.offlineCourses.filter((course) => (
        group.category === 'programming' ? ['programming', 'data'].includes(course.category) : course.category === group.category
      ));
      const card = element('article', 'catalog-card');
      const cover = element('div', `catalog-cover ${index === 0 ? 'cover-green' : 'cover-lilac'}`);
      if (courses[0]) cover.append(courseImage(courses[0], 'catalog-cover-image', true));
      cover.append(element('span', 'cover-label', 'LEARNING PATH'));
      const content = element('div', 'catalog-content');
      content.append(element('h2', '', group.title), element('p', '', 'Choose a course and learn at your own pace.'));
      courses.forEach((course) => {
        const row = element('div', 'path-course-row');
        const open = element('button', 'course-continue', `${course.title} →`);
        open.type = 'button';
        open.dataset.courseSlug = course.slug;
        row.append(open, element('small', '', `${course.lessonCount} lessons`));
        content.append(row);
      });
      card.append(cover, content);
      grid.append(card);
    });
    return;
  }
  try {
    const { paths } = await api('/api/learning-paths');
    const grid = $('#paths-grid');
    grid.replaceChildren();
    paths.forEach((path, index) => {
      const card = element('article', 'catalog-card');
      const cover = element('div', `catalog-cover ${index === 0 ? 'cover-green' : 'cover-lilac'}`);
      cover.append(element('span', 'cover-label', `${path.level.toUpperCase()} LEARNING PATH`));
      cover.append(element('span', 'cover-code', `${path.courses.length} courses`));
      const content = element('div', 'catalog-content');
      content.append(element('h2', '', path.title), element('p', '', path.description));
      const metadata = element('div', 'catalog-footer');
      metadata.append(element('span', '', `${path.courses.length} courses`));
      metadata.append(element('span', '', `${path.lessonCount} lessons`));
      metadata.append(element('span', 'level-pill', `${Math.round(path.estimatedMinutes / 60)} hours`));
      content.append(metadata);
      path.courses.forEach((course) => {
        const row = element('div', 'path-course-row');
        const open = element('button', 'course-continue', `${course.title} →`);
        open.type = 'button';
        open.dataset.courseSlug = course.slug;
        const progress = element('small', '', course.enrolled ? `${course.completedLessons}/${course.lessonCount} lessons` : course.level);
        row.append(open, progress);
        content.append(row);
      });
      card.append(cover, content);
      grid.append(card);
    });
  } catch (error) {
    notify(error.message);
  }
}

function renderCourse(course) {
  state.selectedCourse = course;
  const container = $('#course-detail');
  container.replaceChildren();
  const heading = element('div', 'detail-heading');
  const copy = element('div');
  copy.append(element('p', 'eyebrow', course.category.toUpperCase()), element('h1', '', course.title), element('p', 'welcome-subtitle', course.description));
  heading.append(copy, courseImage(course, 'course-detail-art', true));
  const enroll = element('button', `button ${course.enrolled ? 'button-outline' : 'button-dark'}`, course.enrolled ? 'You’re enrolled' : 'Enroll and start learning →');
  enroll.type = 'button';
  enroll.dataset.enrollCourse = course.id;
  enroll.disabled = course.enrolled;
  heading.append(enroll);
  const columns = element('div', 'detail-columns');
  const main = element('div');
  const outcomeCard = element('section', 'detail-card');
  outcomeCard.append(element('h2', '', 'What you’ll learn'));
  const outcomes = element('ul', 'outcome-list');
  course.outcomes.forEach((outcome) => outcomes.append(element('li', '', outcome)));
  outcomeCard.append(outcomes);
  const videoLink = element('a', 'course-video-link', 'Find course videos on YouTube ↗');
  videoLink.href = videoSearchUrl(`${course.title} course tutorial`);
  videoLink.target = '_blank';
  videoLink.rel = 'noopener noreferrer';
  outcomeCard.append(videoLink);
  main.append(outcomeCard);
  const courseNote = $('#course-note-template').content.firstElementChild.cloneNode(true);
  $('.course-note-copy', courseNote).textContent = course.note;
  const courseSource = $('.course-note-source', courseNote);
  courseSource.href = COURSE_SOURCE_LINKS[course.slug] || 'https://developer.mozilla.org/';
  main.append(courseNote);
  course.modules.forEach((module) => {
    const moduleCard = element('section', 'module-card');
    moduleCard.append(element('h2', 'module-title', module.title));
    const lessonList = element('ol', 'lesson-list');
    module.lessons.forEach((lesson) => {
      const item = element('li');
      const button = element('button', 'lesson-open');
      button.type = 'button';
      button.dataset.lessonId = lesson.id;
      const index = element('span', 'lesson-index', String(lesson.position).padStart(2, '0'));
      const text = element('span', 'lesson-copy');
      text.append(element('strong', '', lesson.title), element('small', '', `${lesson.estimatedMinutes} min · ${lesson.summary}`));
      button.append(index, text, element('span', 'lesson-done', lesson.completed ? '✓' : '→'));
      item.append(button);
      lessonList.append(item);
    });
    moduleCard.append(lessonList);
    main.append(moduleCard);
  });
  const side = element('aside', 'detail-side');
  const meta = element('section', 'detail-card');
  meta.append(element('h2', '', 'Course details'));
  const facts = element('div', 'detail-meta');
  facts.append(element('span', '', `Level: ${course.level}`));
  facts.append(element('span', '', `Lessons: ${course.lessonCount}`));
  facts.append(element('span', '', `Time: ${Math.round(course.estimatedMinutes / 60 * 10) / 10} hours`));
  facts.append(element('span', '', `Progress: ${course.completedLessons}/${course.lessonCount}`));
  meta.append(facts);
  side.append(meta);
  if (course.project) {
    const projectCard = element('section', 'detail-card');
    projectCard.append(element('h2', '', 'Build a project'), element('p', '', course.project.title), element('p', '', course.project.brief));
    const milestones = element('ul', 'outcome-list');
    course.project.milestones.forEach((milestone) => milestones.append(element('li', '', milestone)));
    projectCard.append(milestones);
    const projectButton = element('button', 'button button-outline', course.enrolled ? 'Open project →' : 'Enroll to start');
    projectButton.type = 'button';
    if (course.enrolled) projectButton.dataset.openProject = course.project.id;
    else projectButton.dataset.courseSlug = course.slug;
    projectCard.append(projectButton);
    side.append(projectCard);
  }
  columns.append(main, side);
  container.append(heading, columns);
  showView('course');
}

async function openCourse(slug) {
  if (usesLocalLearning()) {
    const course = state.offlineCourses.find((item) => item.slug === slug);
    if (!course) {
      notify('This course is not available in the offline catalog.');
      return;
    }
    const data = localLearningData();
    const lessons = course.modules.flatMap((module) => module.lessons);
    const completedLessons = lessons.filter((lesson) => data.progress[lesson.id]?.status === 'completed').length;
    renderCourse({
      ...course,
      enrolled: data.enrolledCourseIds.includes(course.id),
      bookmarked: data.bookmarkedCourseIds.includes(course.id),
      completedLessons,
      progress: lessons.length ? Math.round((completedLessons / lessons.length) * 100) : 0,
      modules: course.modules.map((module) => ({
        ...module,
        lessons: module.lessons.map((lesson) => ({
          ...lesson,
          completed: data.progress[lesson.id]?.status === 'completed',
        })),
      })),
    });
    return;
  }
  try {
    const { course } = await api(`/api/courses/${encodeURIComponent(slug)}`);
    renderCourse(course);
  } catch (error) {
    notify(error.message);
  }
}

async function enroll(courseId) {
  if (usesLocalLearning()) {
    try {
      if (state.guestMode) LearnBuildOfflineAuth.guestEnroll(courseId);
      else LearnBuildOfflineAuth.enroll(courseId);
      await loadOfflineWorkspace(state.user);
      const course = state.offlineCourses.find((item) => item.id === courseId);
      if (course) openCourse(course.slug);
    } catch (error) {
      notify(error.message);
    }
    return;
  }
  try {
    await api('/api/enrollments', { method: 'POST', body: { courseId } });
    notify('You’re enrolled. Pick a lesson to get started.');
    const course = state.courses.find((item) => item.id === courseId);
      if (course) await openCourse(course.slug);
    await refreshDashboard();
  } catch (error) {
    notify(error.message);
  }
}

function renderLessonVisual(lesson) {
  const guide = LearnBuildCourseCatalog.LESSON_VISUALS[lesson.id];
  if (!guide) return null;

  const section = element('section', 'lesson-visual');
  const heading = element('h2', 'lesson-block', 'Visual guide');
  heading.id = `visual-guide-${lesson.id}`;
  section.setAttribute('aria-labelledby', heading.id);
  section.append(heading);

  const figure = element('figure', 'lesson-visual-figure');
  const diagram = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  diagram.classList.add('lesson-visual-diagram');
  diagram.setAttribute('viewBox', '0 0 720 80');
  diagram.setAttribute('role', 'img');
  diagram.setAttribute('aria-label', `${guide.title}: ${guide.steps.map(([title, detail]) => `${title}. ${detail}`).join(' ')}`);
  const track = document.createElementNS('http://www.w3.org/2000/svg', 'line');
  track.classList.add('visual-flow-line');
  track.setAttribute('x1', '72');
  track.setAttribute('y1', '40');
  track.setAttribute('x2', '648');
  track.setAttribute('y2', '40');
  diagram.append(track);
  [72, 360, 648].forEach((center, index) => {
    const node = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    node.classList.add('visual-flow-node');
    node.setAttribute('cx', String(center));
    node.setAttribute('cy', '40');
    node.setAttribute('r', '18');
    diagram.append(node);
    const number = document.createElementNS('http://www.w3.org/2000/svg', 'text');
    number.classList.add('visual-flow-number');
    number.setAttribute('x', String(center));
    number.setAttribute('y', '45');
    number.setAttribute('text-anchor', 'middle');
    number.textContent = String(index + 1);
    diagram.append(number);
  });
  figure.append(diagram, element('figcaption', 'lesson-visual-caption', guide.title));

  const steps = element('ol', 'lesson-visual-steps');
  guide.steps.forEach(([title, detail], index) => {
    const item = element('li', 'lesson-visual-step');
    item.append(element('span', 'visual-step-number', String(index + 1)));
    const copy = element('div', 'visual-step-copy');
    copy.append(element('h3', '', title), element('p', '', detail));
    item.append(copy);
    steps.append(item);
  });
  figure.append(steps);
  section.append(figure);
  return section;
}

function renderLesson(lesson) {
  state.selectedLesson = lesson;
  const container = $('#lesson-detail');
  container.replaceChildren();
  const topline = element('div', 'lesson-topline');
  const back = element('button', 'button button-outline', '← Back to course');
  back.type = 'button';
  back.dataset.backCourse = lesson.courseSlug;
  topline.append(back, element('span', '', `${lesson.moduleTitle} · ${lesson.estimatedMinutes} min`));
  const layout = element('div', 'lesson-layout');
  const main = element('article', 'lesson-content-card');
  main.append(element('p', 'eyebrow', lesson.courseTitle.toUpperCase()), element('h1', '', lesson.title), element('p', 'welcome-subtitle', lesson.summary));
  const videoLink = element('a', 'course-video-link lesson-video-link', `Find a video for this lesson on YouTube ↗`);
  videoLink.href = videoSearchUrl(`${lesson.courseTitle} ${lesson.title} tutorial`);
  videoLink.target = '_blank';
  videoLink.rel = 'noopener noreferrer';
  main.append(videoLink);
  const sourceLink = element('a', 'course-video-link lesson-video-link', 'Open the official reference ↗');
  sourceLink.href = COURSE_SOURCE_LINKS[lesson.courseSlug] || 'https://developer.mozilla.org/';
  sourceLink.target = '_blank';
  sourceLink.rel = 'noopener noreferrer';
  main.append(sourceLink);
  lesson.content.forEach(([kind, text]) => {
    if (kind === 'heading') main.append(element('h2', 'lesson-block', text));
    else if (kind === 'code') main.append(element('pre', 'lesson-code', text));
    else main.append(element('p', 'lesson-block', text));
  });
  const visual = renderLessonVisual(lesson);
  if (visual) main.append(visual);
  if (lesson.notes?.length) {
    const notes = $('#lesson-notes-template').content.firstElementChild.cloneNode(true);
    const paragraphs = $('.lesson-note-paragraphs', notes);
    const groupLabels = ['Core ideas', 'Building blocks', 'Put it into practice', 'Check your understanding', 'Further tips'];
    const groupSize = Math.ceil(lesson.notes.length / groupLabels.length);
    for (let start = 0; start < lesson.notes.length; start += groupSize) {
      const groupIndex = Math.floor(start / groupSize);
      const end = Math.min(start + groupSize, lesson.notes.length);
      const group = element('details', 'lesson-note-group');
      group.open = start === 0;
      group.append(element('summary', '', `${groupLabels[groupIndex] || 'More notes'} · ${start + 1}–${end}`));
      const groupContent = element('div', 'lesson-note-group-content');
      lesson.notes.slice(start, end).forEach((note) => groupContent.append(element('p', '', note)));
      group.append(groupContent);
      paragraphs.append(group);
    }
    notes.insertBefore(element('p', 'lesson-notes-intro', `${lesson.notes.length} bite-sized notes, grouped so you can focus on one part at a time.`), paragraphs);
    main.append(notes);
  }
  const aside = element('aside', 'lesson-aside');
  if (lesson.exercise) {
    const exerciseCard = element('section', 'detail-card');
    exerciseCard.append(element('p', 'eyebrow', 'QUICK QUIZ'), element('h2', '', lesson.exercise.prompt));
    const options = element('div');
    lesson.exercise.options.forEach((option, index) => {
      const label = element('label', 'exercise-option');
      const input = element('input');
      input.type = 'radio';
      input.name = 'exercise-answer';
      input.value = String(index);
      label.append(input, element('span', '', option));
      options.append(label);
    });
    const feedback = element('p', 'exercise-feedback');
    feedback.id = 'exercise-feedback';
    const check = element('button', 'button button-dark exercise-check', 'Check answer');
    check.type = 'button';
    check.dataset.checkLesson = lesson.id;
    exerciseCard.append(options, check, feedback);
    aside.append(exerciseCard);
  }
  const completeCard = element('section', 'detail-card');
  completeCard.append(element('h2', '', lesson.progressStatus === 'completed' ? 'Lesson completed' : 'Save your progress'));
  const complete = element('button', 'button button-outline lesson-complete', lesson.progressStatus === 'completed' ? 'Completed ✓' : 'Mark lesson complete');
  complete.type = 'button';
  complete.dataset.completeLesson = lesson.id;
  complete.disabled = lesson.progressStatus === 'completed';
  completeCard.append(complete);
  const nav = element('div', 'lesson-nav');
  const currentIndex = lesson.navigation.findIndex((item) => item.id === lesson.id);
  const previous = lesson.navigation[currentIndex - 1];
  const next = lesson.navigation[currentIndex + 1];
  if (previous) {
    const button = element('button', 'button button-outline', `← ${previous.title}`);
    button.type = 'button';
    button.dataset.lessonId = previous.id;
    nav.append(button);
  } else nav.append(element('span'));
  if (next) {
    const button = element('button', 'button button-dark', `Next: ${next.title} →`);
    button.type = 'button';
    button.dataset.lessonId = next.id;
    nav.append(button);
  }
  completeCard.append(nav);
  aside.append(completeCard);
  layout.append(main, aside);
  container.append(topline, layout);
  showView('lesson');
  window.setTimeout(() => {
    if (lesson.lastPosition > 0) window.scrollTo({ top: lesson.lastPosition, behavior: 'smooth' });
  }, 50);
}

async function openLesson(lessonId) {
  if (state.selectedLesson) await saveLessonProgress();
  if (usesLocalLearning()) {
    const course = state.offlineCourses.find((item) => item.modules.some((module) => module.lessons.some((lesson) => lesson.id === lessonId)));
    let data = localLearningData();
    if (!course || (!state.guestMode && !data.enrolledCourseIds.includes(course.id))) {
      notify('Enroll in this course before opening its lessons.');
      return;
    }
    if (state.guestMode && !data.enrolledCourseIds.includes(course.id)) {
      LearnBuildOfflineAuth.guestEnroll(course.id);
      data = localLearningData();
    }
    const allLessons = course.modules.flatMap((module) => module.lessons.map((lesson) => ({
      ...lesson,
      moduleTitle: module.title,
      courseSlug: course.slug,
      courseTitle: course.title,
    })));
    const lesson = allLessons.find((item) => item.id === lessonId);
    const savedProgress = data.progress[lessonId] || {};
    renderLesson({
      ...lesson,
      navigation: allLessons.map((item) => ({
        id: item.id,
        title: item.title,
        position: item.position,
        completed: data.progress[item.id]?.status === 'completed',
      })),
      exercise: lesson.exercise,
      progressStatus: savedProgress.status || 'in_progress',
      lastPosition: savedProgress.lastPosition || 0,
    });
    return;
  }
  try {
    const { lesson } = await api(`/api/lessons/${encodeURIComponent(lessonId)}`);
    renderLesson(lesson);
  } catch (error) {
    notify(error.message);
  }
}

async function saveLessonProgress(status = 'in_progress') {
  if (!state.selectedLesson || state.savingPosition) return;
  state.savingPosition = true;
  const lesson = state.selectedLesson;
  try {
    if (usesLocalLearning()) {
      const saveProgress = state.guestMode ? LearnBuildOfflineAuth.guestSaveProgress : LearnBuildOfflineAuth.saveProgress;
      saveProgress(lesson.id, {
        status,
        lastPosition: Math.max(0, Math.round(window.scrollY)),
      });
      if (status === 'completed') lesson.progressStatus = 'completed';
      lesson.lastPosition = Math.max(0, Math.round(window.scrollY));
      return;
    }
    await api(`/api/lessons/${encodeURIComponent(lesson.id)}/progress`, {
      method: 'PUT',
      body: { status, lastPosition: Math.max(0, Math.round(window.scrollY)) },
    });
    if (status === 'completed') lesson.progressStatus = 'completed';
  } catch (error) {
    if (error.status !== 401) notify(error.message);
  } finally {
    state.savingPosition = false;
  }
}

async function checkExercise(lessonId) {
  const selected = $('input[name="exercise-answer"]:checked');
  const feedback = $('#exercise-feedback');
  if (!selected) {
    feedback.textContent = 'Choose an answer first.';
    feedback.classList.add('is-wrong');
    return;
  }
  try {
    if (usesLocalLearning()) {
      const response = await fetch(`/api/offline-exercises/${encodeURIComponent(lessonId)}/check`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ answerIndex: Number(selected.value) }),
        credentials: 'same-origin',
        cache: 'no-store',
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result?.error?.message || 'The answer could not be checked.');
      feedback.textContent = `${result.passed ? 'That’s right. ' : 'Not quite. '}${result.explanation}`;
      feedback.classList.toggle('is-wrong', !result.passed);
      if (result.passed) {
        await saveLessonProgress('completed');
        const completeButton = $('[data-complete-lesson]');
        completeButton.textContent = 'Completed ✓';
        completeButton.disabled = true;
        void refreshDashboard();
      }
      return;
    }
    const result = await api(`/api/lessons/${encodeURIComponent(lessonId)}/check`, {
      method: 'POST',
      body: { answerIndex: Number(selected.value) },
    });
    feedback.textContent = `${result.passed ? 'That’s right. ' : 'Not quite. '}${result.explanation}`;
    feedback.classList.toggle('is-wrong', !result.passed);
    if (result.passed) {
      state.selectedLesson.progressStatus = 'completed';
      const completeButton = $('[data-complete-lesson]');
      completeButton.textContent = 'Completed ✓';
      completeButton.disabled = true;
      void refreshDashboard();
    }
  } catch (error) {
    feedback.textContent = error.message;
    feedback.classList.add('is-wrong');
  }
}

async function refreshDashboard() {
  if (usesLocalLearning()) {
    await loadOfflineWorkspace(state.user);
    return;
  }
  const dashboard = await api('/api/me/dashboard');
  updateDashboard(dashboard);
}

async function loadProjects() {
  if (state.guestMode) {
    renderProjects([]);
    const prompt = $('.project-prompt', $('#projects-grid'));
    setText(prompt.querySelector('h2'), 'Sign in to save your projects.');
    setText(prompt.querySelector('p'), 'You can explore courses as a guest. An account is needed to submit projects.');
    const signIn = element('button', 'button button-dark', 'Sign in →');
    signIn.type = 'button';
    signIn.dataset.signIn = 'true';
    prompt.replaceChildren(element('span', 'prompt-spark', '✳'), prompt.querySelector('h2'), prompt.querySelector('p'), signIn);
    return;
  }
  try {
    const { projects } = await api('/api/me/projects');
    renderProjects(projects);
  } catch (error) {
    notify(error.message);
  }
}

async function loadSaved() {
  if (usesLocalLearning()) {
    const ids = localLearningData().bookmarkedCourseIds;
    const courses = state.offlineCourses.filter((course) => ids.includes(course.id));
    const list = $('#saved-list');
    list.replaceChildren();
    courses.forEach((course) => {
      const row = element('article', 'course-row');
      const info = element('div', 'course-info');
      info.append(element('span', 'course-category', course.category.toUpperCase()), element('h3', '', course.title), element('p', '', course.description));
      const open = element('button', 'course-continue', 'Open course →');
      open.type = 'button';
      open.dataset.courseSlug = course.slug;
      const remove = element('button', 'bookmark-button', '♥');
      remove.type = 'button';
      remove.dataset.bookmarkId = course.id;
      remove.setAttribute('aria-pressed', 'true');
      remove.setAttribute('aria-label', `Remove ${course.title} from saved courses`);
      row.append(info, open, remove);
      list.append(row);
    });
    $('#saved-empty').hidden = courses.length > 0;
    return;
  }
  try {
    const { courses } = await api('/api/me/bookmarks');
    const list = $('#saved-list');
    list.replaceChildren();
    courses.forEach((course) => {
      const row = element('article', 'course-row');
      const thumb = element('div', `course-thumb ${course.category === 'web' ? 'thumb-web' : course.category === 'data' ? 'thumb-peach' : 'thumb-js'}`);
      thumb.setAttribute('aria-hidden', 'true');
      thumb.append(element('span', 'thumb-mark', course.category === 'web' ? '</>' : course.category === 'data' ? '✳' : 'JS'));
      const info = element('div', 'course-info');
      info.append(element('span', 'course-category', course.category.toUpperCase()), element('h3', '', course.title), element('p', '', course.description));
      const open = element('button', 'course-continue', 'Open course →');
      open.type = 'button';
      open.dataset.courseSlug = course.slug;
      const remove = element('button', 'bookmark-button', '♥');
      remove.type = 'button';
      remove.dataset.bookmarkId = state.courses.find((item) => item.slug === course.slug)?.id || '';
      remove.setAttribute('aria-label', `Remove ${course.title} from saved courses`);
      remove.setAttribute('aria-pressed', 'true');
      row.append(thumb, info, open, remove);
      list.append(row);
    });
    $('#saved-empty').hidden = courses.length > 0;
  } catch (error) {
    notify(error.message);
  }
}

function renderProjects(projects) {
  const grid = $('#projects-grid');
  grid.replaceChildren();
  projects.forEach((project, index) => {
    const card = element('article', 'project-card');
    const art = element('div', `project-art ${index % 2 ? 'project-art-two' : 'project-art-one'}`);
    const preview = element('div', index % 2 ? 'project-note' : 'project-browser');
    preview.append(element('small', '', project.courseTitle.toUpperCase()), element('b', '', project.title));
    art.append(preview, element('span', 'project-step', `${String(index + 1).padStart(2, '0')} / ${projects.length}`));
    const body = element('div', 'project-card-body');
    const line = element('div', 'project-title-line');
    const title = element('div');
    title.append(element('span', 'course-category', project.courseTitle.toUpperCase()), element('h2', '', project.title));
    line.append(title, element('span', `status-pill ${project.submissionId ? 'status-progress' : 'status-ready'}`, project.submissionId ? 'Submitted' : 'Ready to start'));
    body.append(line, element('p', '', project.brief));
    const progress = element('div', 'project-progress');
    const track = element('div', 'progress-track');
    const fill = element('span');
    fill.style.width = `${project.milestones.length ? Math.round((project.milestonesCompleted / project.milestones.length) * 100) : 0}%`;
    track.append(fill);
    progress.append(track, element('span', '', `${project.milestonesCompleted || 0} of ${project.milestones.length} milestones`));
    const submit = element('button', 'text-button project-link', project.enrolled
      ? project.submissionId ? 'Update submission →' : 'Open project brief →'
      : 'Enroll to start →');
    submit.type = 'button';
    if (project.enrolled) submit.dataset.submitProject = project.id;
    else submit.dataset.courseSlug = project.courseSlug;
    body.append(progress, submit);
    card.append(art, body);
    grid.append(card);
  });
  const prompt = element('article', 'project-prompt');
  prompt.append(element('span', 'prompt-spark', '✳'), element('h2', '', 'Your next project is waiting.'), element('p', '', 'Explore a skill and turn it into something real.'));
  const explore = element('button', 'button button-lime', 'Find a course →');
  explore.type = 'button';
  explore.dataset.viewLink = 'learn';
  prompt.append(explore);
  grid.append(prompt);
}

function openSubmission(projectId) {
  api('/api/me/projects').then(({ projects }) => {
    const project = projects.find((item) => item.id === projectId);
    if (!project) throw new Error('Project not found.');
    state.activeProject = project;
    setText($('#submission-title'), project.title);
    setText($('#submission-brief'), project.brief);
    const milestones = $('#submission-form [name="milestonesCompleted"]');
    milestones.replaceChildren();
    project.milestones.forEach((_, index) => {
      const option = element('option', '', `${index} of ${project.milestones.length}`);
      option.value = String(index);
      milestones.append(option);
    });
    const allDone = element('option', '', `All ${project.milestones.length} milestones`);
    allDone.value = String(project.milestones.length);
    milestones.append(allDone);
    if (project.submissionId) {
      $('#submission-form [name="description"]').value = project.description || '';
      $('#submission-form [name="repositoryUrl"]').value = project.repositoryUrl || '';
      $('#submission-form [name="milestonesCompleted"]').value = String(project.milestonesCompleted || 0);
      $('#submission-form [name="visibility"]').value = project.visibility || 'private';
    } else {
      $('#submission-form').reset();
      $('#submission-form [name="milestonesCompleted"]').value = '0';
      $('#submission-form [name="visibility"]').value = 'private';
    }
    $('#submission-error').textContent = '';
    $('#project-dialog').showModal();
  }).catch((error) => notify(error.message));
}

async function loadPortfolio() {
  if (usesLocalLearning()) {
    renderPortfolio({ user: state.user, projects: [] });
    return;
  }
  try {
    const result = await api('/api/portfolio/me');
    renderPortfolio(result);
  } catch (error) {
    notify(error.message);
  }
}

function renderPortfolio(result) {
  const user = result.user;
  const profile = $('#portfolio-profile');
  profile.replaceChildren();
  const initials = user.displayName.split(/\s+/).slice(0, 2).map((part) => part[0]).join('').toUpperCase();
  profile.append(element('div', 'avatar avatar-large', initials));
  const info = element('div');
  const name = element('h2');
  name.append(document.createTextNode(user.displayName), element('span', 'private-badge', `${user.visibility === 'public' ? 'Public' : 'Private'} portfolio`));
  info.append(name, element('p', '', user.learningGoal || 'Learning one practical skill at a time.'));
  if (usesLocalLearning()) {
    info.append(element('p', 'offline-profile-note', state.guestMode
      ? 'This guest profile is saved only in this browser.'
      : 'This offline profile is private to this browser.'));
  } else {
    const url = element('span', 'portfolio-url');
    const publicUrl = `${window.location.origin}/?portfolio=${encodeURIComponent(user.handle)}`;
    const link = element('a', '', `${window.location.host}/?portfolio=${user.handle}`);
    link.href = publicUrl;
    link.target = '_blank';
    link.rel = 'noopener noreferrer';
    const copy = element('button', '', '↗');
    copy.type = 'button';
    copy.setAttribute('aria-label', 'Copy portfolio link');
    copy.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(publicUrl);
        notify('Portfolio link copied.');
      } catch {
        notify('Copying is not available in this browser.');
      }
    });
    url.append(link, copy);
    info.append(url);
  }
  const edit = element('button', 'button button-outline edit-profile', state.guestMode ? 'Sign in' : state.offlineMode ? 'Sign out' : 'Edit profile');
  edit.type = 'button';
  edit.addEventListener('click', state.guestMode ? () => showAuth() : state.offlineMode ? logout : toggleProfileEditor);
  profile.append(info, edit);
  const addProjectButton = $('[data-add-project]');
  if (addProjectButton) addProjectButton.hidden = usesLocalLearning();
  if (!usesLocalLearning()) renderProfileEditor(user);
  else $('#profile-editor').hidden = true;
  const grid = $('#portfolio-grid');
  grid.replaceChildren();
  $('#portfolio-project-count').textContent = String(result.projects.length);
  const portfolioProjects = [...result.projects].sort((first, second) => {
    const difference = new Date(second.submittedAt) - new Date(first.submittedAt);
    return state.projectSort === 'recent' ? difference : -difference;
  });
  const sortButton = $('.sort-button');
  if (sortButton) sortButton.firstChild.textContent = state.projectSort === 'recent' ? 'Recently updated ' : 'Oldest first ';
  portfolioProjects.forEach((project, index) => {
    const card = element('article', 'portfolio-item');
    card.append(element('span', 'status-pill status-progress', `${project.visibility} · ${project.milestonesCompleted} milestones`));
    card.append(element('h3', '', project.projectTitle), element('p', '', project.description), element('p', 'course-category', project.courseTitle));
    if (project.repositoryUrl) {
      const link = element('a', '', 'Open project link ↗');
      link.href = project.repositoryUrl;
      link.target = '_blank';
      link.rel = 'noopener noreferrer';
      card.append(link);
    }
    card.append(element('div', 'tech-tags', new Date(project.submittedAt).toLocaleDateString()));
    grid.append(card);
  });
  if (!usesLocalLearning()) {
    const add = element('button', 'add-project-card', '');
    add.type = 'button';
    add.append(element('span', '', '+'), element('strong', '', 'Submit a project'), element('small', '', 'Share something you’ve built'));
    add.addEventListener('click', () => void beginProjectSubmission());
    grid.append(add);
  }
}

function renderProfileEditor(user) {
  const editor = $('#profile-editor');
  editor.replaceChildren();
  const form = element('form', 'profile-editor-form');
  const nameLabel = element('label', '', 'Display name');
  const nameInput = element('input');
  nameInput.name = 'displayName';
  nameInput.value = user.displayName;
  nameInput.maxLength = 60;
  nameInput.required = true;
  nameLabel.append(nameInput);
  const levelLabel = element('label', '', 'Skill level');
  const levelSelect = element('select');
  levelSelect.name = 'skillLevel';
  [['beginner', 'Beginner'], ['intermediate', 'Intermediate'], ['advanced', 'Advanced']].forEach(([value, title]) => {
    const option = element('option', '', title);
    option.value = value;
    option.selected = user.skillLevel === value;
    levelSelect.append(option);
  });
  levelLabel.append(levelSelect);
  const goalLabel = element('label', '', 'Learning goal');
  const goalInput = element('input');
  goalInput.name = 'learningGoal';
  goalInput.value = user.learningGoal || '';
  goalInput.maxLength = 160;
  goalInput.placeholder = 'What would you like to build?';
  goalLabel.append(goalInput);
  const visibilityLabel = element('label', '', 'Portfolio visibility');
  const visibilitySelect = element('select');
  visibilitySelect.name = 'visibility';
  [['private', 'Private by default'], ['public', 'Public profile']].forEach(([value, title]) => {
    const option = element('option', '', title);
    option.value = value;
    option.selected = user.visibility === value;
    visibilitySelect.append(option);
  });
  visibilityLabel.append(visibilitySelect);
  const error = element('p', 'form-error');
  const save = element('button', 'button button-dark', 'Save profile');
  save.type = 'submit';
  const exportButton = element('button', 'button button-outline', 'Export my data');
  exportButton.type = 'button';
  exportButton.addEventListener('click', exportMyData);
  const deleteButton = element('button', 'button button-outline', 'Delete account');
  deleteButton.type = 'button';
  deleteButton.addEventListener('click', deleteAccount);
  const logoutButton = element('button', 'button button-outline', 'Sign out');
  logoutButton.type = 'button';
  logoutButton.addEventListener('click', logout);
  form.append(nameLabel, levelLabel, goalLabel, visibilityLabel, error, save, exportButton, deleteButton, logoutButton);
  form.addEventListener('submit', saveProfile);
  editor.append(form);
}

function toggleProfileEditor() {
  const editor = $('#profile-editor');
  editor.hidden = !editor.hidden;
}

async function saveProfile(event) {
  event.preventDefault();
  const form = event.currentTarget;
  const values = new FormData(form);
  const error = $('.form-error', form);
  try {
    await api('/api/me/profile', {
      method: 'PATCH',
      body: {
        displayName: values.get('displayName'),
        skillLevel: values.get('skillLevel'),
        learningGoal: values.get('learningGoal'),
        visibility: values.get('visibility'),
      },
    });
    await loadPortfolio();
    await refreshDashboard();
    $('#profile-editor').hidden = true;
    notify('Profile saved.');
  } catch (problem) {
    error.textContent = problem.message;
  }
}

async function exportMyData() {
  try {
    const data = await api('/api/me/export');
    const url = URL.createObjectURL(new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' }));
    const link = element('a');
    link.href = url;
    link.download = 'learnbuild-export.json';
    link.click();
    URL.revokeObjectURL(url);
    notify('Your data export is ready.');
  } catch (error) {
    notify(error.message);
  }
}

async function deleteAccount() {
  if (!window.confirm('Delete your LearnBuild account and saved learning data? This cannot be undone.')) return;
  const password = window.prompt('Enter your current password to confirm account deletion.');
  if (!password) return;
  try {
    await api('/api/me', { method: 'DELETE', body: { password } });
    state.user = null;
    showAuth('Your account has been deleted.');
    setAuthMode('signup');
  } catch (error) {
    notify(error.message);
  }
}

async function logout() {
  if (state.offlineMode) {
    try {
      LearnBuildOfflineAuth.signOut();
      state.user = null;
      state.dashboard = null;
      setAuthMode('login');
      showAuth('You have signed out.');
    } catch (error) {
      notify(error.message);
    }
    return;
  }
  try {
    await api('/api/auth/logout', { method: 'POST', body: {} });
    try {
      LearnBuildOfflineAuth.signOut();
    } catch (error) {
      notify(`Offline session could not be cleared: ${error.message}`);
    }
    state.user = null;
    state.dashboard = null;
    setAuthMode('login');
    showAuth('You have signed out.');
  } catch (error) {
    if (!isDatabaseUnavailable(error)) {
      notify(error.message);
      return;
    }
    enableOfflineMode();
    try {
      LearnBuildOfflineAuth.signOut();
      state.user = null;
      state.dashboard = null;
      setAuthMode('login');
      showAuth('You have signed out.');
    } catch (storageError) {
      notify(storageError.message);
    }
  }
}

async function renderPublicPortfolio(handle) {
  $('.app-shell').classList.add('public-view');
  try {
    const result = await api(`/api/portfolio/${encodeURIComponent(handle)}`);
    setText($('#public-portfolio-title'), `${result.user.displayName}’s portfolio`);
    setText($('#public-portfolio-description'), result.user.learningGoal || 'A selection of projects built while learning.');
    const grid = $('#public-portfolio-items');
    grid.replaceChildren();
    result.projects.forEach((project) => {
      const card = element('article', 'portfolio-item');
      card.append(element('h2', '', project.projectTitle), element('p', '', project.description), element('p', 'course-category', project.courseTitle));
      if (project.repositoryUrl) {
        const link = element('a', '', 'Open project ↗');
        link.href = project.repositoryUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        card.append(link);
      }
      grid.append(card);
    });
    $('#public-portfolio-empty').hidden = result.projects.length > 0;
    showView('public-portfolio');
  } catch (error) {
    setText($('#public-portfolio-title'), 'Portfolio unavailable');
    setText($('#public-portfolio-description'), error.message);
    showView('public-portfolio');
  }
}

async function submitProject(event) {
  event.preventDefault();
  if (!state.activeProject) return;
  const form = event.currentTarget;
  const values = new FormData(form);
  try {
    await api(`/api/projects/${encodeURIComponent(state.activeProject.id)}/submissions`, {
      method: 'POST',
      body: {
        description: values.get('description'),
        repositoryUrl: values.get('repositoryUrl'),
        milestonesCompleted: Number(values.get('milestonesCompleted')),
        visibility: values.get('visibility'),
      },
    });
    $('#project-dialog').close();
    notify('Project submission saved.');
    await loadProjects();
    await loadPortfolio();
  } catch (error) {
    $('#submission-error').textContent = error.message;
  }
}

function toggleBookmark(button) {
  const courseId = button.dataset.bookmarkId;
  const isSaved = button.getAttribute('aria-pressed') === 'true';
  if (usesLocalLearning()) {
    try {
      const toggle = state.guestMode ? LearnBuildOfflineAuth.guestToggleBookmark : LearnBuildOfflineAuth.toggleBookmark;
      toggle(courseId);
      void loadOfflineWorkspace(state.user).catch((error) => notify(error.message));
      if (!$('#view-saved').hidden) void loadSaved();
      notify(isSaved ? 'Removed from saved courses.' : 'Saved for later in this browser.');
    } catch (error) {
      notify(error.message);
    }
    return;
  }
  const request = isSaved
    ? api(`/api/me/bookmarks/${encodeURIComponent(courseId)}`, { method: 'DELETE', body: {} })
    : api('/api/me/bookmarks', { method: 'POST', body: { courseId } });
  request.then(() => {
    notify(isSaved ? 'Removed from saved courses.' : 'Saved for later.');
    void loadCatalog();
    void refreshDashboard();
    if (!$('#view-saved').hidden) void loadSaved();
  }).catch((error) => notify(error.message));
}

function setupEvents() {
  navButtons.forEach((button) => button.addEventListener('click', () => showView(button.dataset.view)));
  document.addEventListener('click', (event) => {
    const target = event.target.closest('button');
    if (!target) return;
    if (target.dataset.viewLink) showView(target.dataset.viewLink);
    if (target.dataset.signIn) showAuth();
    if (target.dataset.courseSlug) void openCourse(target.dataset.courseSlug);
    if (target.dataset.lessonId) void openLesson(target.dataset.lessonId);
    if (target.dataset.enrollCourse) void enroll(target.dataset.enrollCourse);
    if (target.dataset.bookmarkId) toggleBookmark(target);
    if (target.dataset.checkLesson) void checkExercise(target.dataset.checkLesson);
    if (target.dataset.completeLesson) {
      void saveLessonProgress('completed').then(() => {
        target.textContent = 'Completed ✓';
        target.disabled = true;
        void refreshDashboard();
      });
    }
    if (target.dataset.backCourse) void openCourse(target.dataset.backCourse);
    if (target.dataset.openProject) {
      showView('projects');
      openSubmission(target.dataset.openProject);
    }
    if (target.dataset.submitProject) openSubmission(target.dataset.submitProject);
    if (target.hasAttribute('data-add-project')) void beginProjectSubmission();
    if (target.classList.contains('avatar-top')) showView('portfolio');
    if (target.classList.contains('profile-button')) showView('portfolio');
    if (target.classList.contains('notification-button')) notify('You’re all caught up.');
    if (target.classList.contains('sort-button')) {
      state.projectSort = state.projectSort === 'recent' ? 'oldest' : 'recent';
      void loadPortfolio();
    }
    if (target.classList.contains('dialog-close')) $('#project-dialog').close();
    if (target.dataset.logout) void logout();
  });

  $$('[data-filter]').forEach((button) => button.addEventListener('click', () => {
    state.activeFilter = button.dataset.filter;
    $$('[data-filter]').forEach((filter) => {
      const active = filter === button;
      filter.classList.toggle('selected', active);
      filter.setAttribute('aria-pressed', String(active));
    });
    void loadCatalog();
  }));
  $('#level-filter').addEventListener('change', () => void loadCatalog());
  $('#global-search').addEventListener('input', () => {
    if (!$('#view-learn').hidden) void loadCatalog();
  });
  $('#global-search').addEventListener('keydown', (event) => {
    if (event.key === 'Enter') showView('learn');
    if (event.key === 'Escape') {
      event.currentTarget.value = '';
      void loadCatalog();
      event.currentTarget.blur();
    }
  });
  document.addEventListener('keydown', (event) => {
    if (event.key === '/' && !['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName) && $('#auth-screen').hidden) {
      event.preventDefault();
      $('#global-search').focus();
    }
  });

  $('#auth-toggle').addEventListener('click', () => {
    const next = $('#auth-form').dataset.mode === 'signup' ? 'login' : 'signup';
    setAuthMode(next);
  });
  $('#continue-as-guest').addEventListener('click', hideAuth);
  $('#account-action').addEventListener('click', () => showAuth());
  $('#auth-form').addEventListener('submit', async (event) => {
    event.preventDefault();
    const form = event.currentTarget;
    const values = new FormData(form);
    const mode = form.dataset.mode;
    const credentials = {
      displayName: values.get('displayName'),
      email: values.get('email'),
      password: values.get('password'),
    };
    const button = $('.auth-submit', form);
    button.disabled = true;
    $('#auth-error').textContent = '';
    try {
      if (state.offlineMode) {
        const user = await offlineAuthenticate(mode, credentials);
        state.guestMode = false;
        updateIdentity(user);
        hideAuth();
        form.reset();
        await loadOfflineWorkspace(user);
        notify(mode === 'signup' ? 'Your offline account is ready.' : 'You’re signed in offline.');
        return;
      }

      let result;
      try {
        result = await api(`/api/auth/${mode}`, { method: 'POST', body: credentials });
      } catch (error) {
        if (error.code === 'CREDENTIALS_INVALID' && mode === 'login') {
          try {
            const user = await LearnBuildOfflineAuth.signIn(credentials);
            enableOfflineMode();
            state.guestMode = false;
            updateIdentity(user);
            hideAuth();
            form.reset();
            await loadOfflineWorkspace(user);
            notify('You’re signed in to your offline browser account.');
            return;
          } catch (offlineError) {
            if (offlineError.message !== 'Email or password is incorrect.') throw offlineError;
          }
        }
        if (!isDatabaseUnavailable(error)) throw error;
        enableOfflineMode();
        const user = await offlineAuthenticate(mode, credentials);
        state.guestMode = false;
        updateIdentity(user);
        hideAuth();
        form.reset();
        await loadOfflineWorkspace(user);
        notify(mode === 'signup' ? 'Your offline account is ready.' : 'You’re signed in offline.');
        return;
      }

      updateCsrf(result.csrfToken);
      let user = result.user;
      try {
        user = await LearnBuildOfflineAuth.saveAccount(credentials, user);
      } catch (error) {
        notify(`Offline sign-in could not be saved in this browser: ${error.message}`);
      }
      state.guestMode = false;
      updateIdentity(user);
      hideAuth();
      form.reset();
      try {
        await loadWorkspace();
      } catch (error) {
        if (!isDatabaseUnavailable(error)) throw error;
        enableOfflineMode();
        user = LearnBuildOfflineAuth.currentUser() || user;
        await loadOfflineWorkspace(user);
      }
      notify(mode === 'signup' ? 'Your account is ready. Welcome!' : 'You’re signed in.');
    } catch (error) {
      $('#auth-error').textContent = error.message;
    } finally {
      button.disabled = false;
    }
  });
  $('#submission-form').addEventListener('submit', submitProject);
  $('#project-dialog').addEventListener('click', (event) => {
    if (event.target === $('#project-dialog')) $('#project-dialog').close();
  });
}

async function loadWorkspace() {
  const [dashboardResult, catalogResult] = await Promise.all([
    api('/api/me/dashboard'),
    api('/api/courses'),
  ]);
  updateDashboard(dashboardResult);
  renderCatalog(catalogResult.courses);
  void loadProjects();
  void loadPortfolio();
}

function isDatabaseUnavailable(error) {
  return error?.code === 'DATABASE_UNAVAILABLE' || error?.status === 503 || error instanceof TypeError;
}

function enableOfflineMode() {
  state.offlineMode = true;
  $('#offline-notice').hidden = false;
  $('#offline-notice').textContent = 'Offline account: progress stays in this browser and will not sync to a server account. Project and portfolio sharing need the database connection.';
  setAuthMode($('#auth-form').dataset.mode || 'login');
  if (state.user) updateIdentity(state.user);
}

function startGuestMode() {
  state.guestMode = true;
  state.user = {
    id: 'guest',
    email: '',
    handle: 'guest',
    displayName: 'Guest Learner',
    role: 'student',
    skillLevel: 'beginner',
    learningGoal: '',
    visibility: 'private',
  };
  $('#offline-notice').hidden = false;
  $('#offline-notice').textContent = 'You’re learning as a guest. Your course progress and saved courses stay in this browser. Sign in to submit projects or use a server account.';
  updateIdentity(state.user);
}

async function loadOfflineWorkspace(user) {
  const catalog = LearnBuildCourseCatalog.OFFLINE_CATALOG;
  let data = localLearningData();
  if (state.guestMode) {
    catalog.forEach((course) => {
      const hasProgress = course.modules.some((module) => module.lessons.some((lesson) => data.progress[lesson.id]));
      if (hasProgress && !data.enrolledCourseIds.includes(course.id)) LearnBuildOfflineAuth.guestEnroll(course.id);
    });
    data = localLearningData();
  }
  const progressByDate = new Map();
  let lessonsCompleted = 0;
  let minutesLearned = 0;
  const offlineCourses = catalog.map((course) => {
    let completedLessons = 0;
    const lessons = course.modules.flatMap((module) => module.lessons);
    lessons.forEach((lesson) => {
      const progress = data.progress[lesson.id];
      if (progress?.status === 'completed') {
        completedLessons += 1;
        lessonsCompleted += 1;
        minutesLearned += lesson.estimatedMinutes;
      }
      if (progress?.updatedAt) {
        const day = progress.updatedAt.slice(0, 10);
        progressByDate.set(day, (progressByDate.get(day) || 0) + 1);
      }
    });
    return {
      ...course,
      enrolled: data.enrolledCourseIds.includes(course.id),
      bookmarked: data.bookmarkedCourseIds.includes(course.id),
      completedLessons,
      progress: lessons.length ? Math.round((completedLessons / lessons.length) * 100) : 0,
    };
  });
  state.offlineCourses = offlineCourses;
  const today = new Date();
  const activityDays = Array.from({ length: 7 }, (_, index) => {
    const date = new Date(today);
    date.setUTCHours(0, 0, 0, 0);
    date.setUTCDate(date.getUTCDate() - (6 - index));
    const day = date.toISOString().slice(0, 10);
    return { day, count: progressByDate.get(day) || 0 };
  });
  const dashboardCourses = offlineCourses.filter((course) => course.enrolled).map((course) => ({
    ...course,
    lesson_count: course.lessonCount,
    completed_lessons: course.completedLessons,
  }));
  updateDashboard({
    user,
    courses: dashboardCourses,
    stats: {
      minutesLearned,
      lessonsCompleted,
      savedCount: data.bookmarkedCourseIds.length,
      projectCount: 0,
    },
    activityDays,
  });
  renderCatalog(offlineCourses);
}

async function offlineAuthenticate(mode, credentials) {
  return mode === 'signup'
    ? LearnBuildOfflineAuth.signUp(credentials)
    : LearnBuildOfflineAuth.signIn(credentials);
}

async function initialize() {
  prettyDate();
  setAuthMode('login');
  setupEvents();
  try {
    const session = await api('/api/session');
    updateCsrf(session.csrfToken);
    const portfolioHandle = new URLSearchParams(window.location.search).get('portfolio');
    if (portfolioHandle) {
      $('#auth-screen').hidden = true;
      $('.app-shell').inert = false;
      await renderPublicPortfolio(portfolioHandle);
      return;
    }
    $('.app-shell').classList.remove('public-view');
    if (!session.user) {
      startGuestMode();
      await loadOfflineWorkspace(state.user);
      hideAuth();
      return;
    }
    state.guestMode = false;
    updateIdentity(session.user);
    await loadWorkspace();
  } catch (error) {
    if (isDatabaseUnavailable(error)) {
      enableOfflineMode();
      let user;
      try {
        user = LearnBuildOfflineAuth.currentUser();
      } catch (storageError) {
        showAuth(`Offline sign-in requires browser storage: ${storageError.message}`);
        return;
      }
      if (user) {
        state.guestMode = false;
        hideAuth();
        try {
          await loadOfflineWorkspace(user);
        } catch (workspaceError) {
          showAuth(`Offline workspace could not be loaded: ${workspaceError.message}`);
        }
      } else {
        startGuestMode();
        await loadOfflineWorkspace(state.user);
      }
    } else {
      startGuestMode();
      try {
        await loadOfflineWorkspace(state.user);
        hideAuth();
      } catch (workspaceError) {
        showAuth(`Offline courses could not be loaded: ${workspaceError.message}`);
      }
    }
  }
}

if ('serviceWorker' in navigator) {
  navigator.serviceWorker.register('service-worker.js').catch((error) => {
    console.error('LearnBuild could not enable offline page caching.', error);
  });
}

initialize();
