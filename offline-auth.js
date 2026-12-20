'use strict';

(function attachOfflineAuth(root, factory) {
  const api = factory();
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  if (root) root.LearnBuildOfflineAuth = api;
}(typeof globalThis === 'undefined' ? this : globalThis, function createOfflineAuth() {
  const STORAGE_KEY = 'learnbuild.offline.accounts.v1';
  const GUEST_STORAGE_KEY = 'learnbuild.guest.learning.v1';
  const ITERATIONS = 210000;
  const EMPTY_LEARNING_DATA = () => ({ enrolledCourseIds: [], progress: {}, bookmarkedCourseIds: [] });

  function getStorage() {
    if (!globalThis.localStorage) throw new Error('Browser storage is not available.');
    return globalThis.localStorage;
  }

  function readState(storage) {
    let value;
    try {
      value = storage.getItem(STORAGE_KEY);
      if (!value) return { accounts: {}, activeEmail: null };
      const state = JSON.parse(value);
      if (!state || typeof state !== 'object' || !state.accounts || typeof state.accounts !== 'object') {
        throw new Error('Stored offline account data is invalid.');
      }
      return state;
    } catch (error) {
      if (error instanceof SyntaxError) throw new Error('Stored offline account data could not be read.');
      throw error;
    }
  }

  function writeState(storage, state) {
    try {
      storage.setItem(STORAGE_KEY, JSON.stringify(state));
    } catch {
      throw new Error('Could not save your offline account in this browser.');
    }
  }

  function readGuestData(storage) {
    let value;
    try {
      value = storage.getItem(GUEST_STORAGE_KEY);
      if (!value) return EMPTY_LEARNING_DATA();
      const data = JSON.parse(value);
      if (!data || typeof data !== 'object' || !Array.isArray(data.enrolledCourseIds)
        || !data.progress || typeof data.progress !== 'object' || !Array.isArray(data.bookmarkedCourseIds)) {
        throw new Error('Stored guest learning data is invalid.');
      }
      return data;
    } catch (error) {
      if (error instanceof SyntaxError) throw new Error('Stored guest learning data could not be read.');
      throw error;
    }
  }

  function writeGuestData(storage, data) {
    try {
      storage.setItem(GUEST_STORAGE_KEY, JSON.stringify(data));
    } catch {
      throw new Error('Could not save your guest learning progress in this browser.');
    }
  }

  function bytesToHex(bytes) {
    return [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('');
  }

  function hexToBytes(value) {
    return Uint8Array.from(value.match(/.{2}/g) || [], (byte) => Number.parseInt(byte, 16));
  }

  async function passwordHash(password, salt) {
    if (!globalThis.crypto?.subtle) throw new Error('Secure browser cryptography is not available.');
    const key = await globalThis.crypto.subtle.importKey(
      'raw',
      new TextEncoder().encode(password),
      'PBKDF2',
      false,
      ['deriveBits'],
    );
    const bits = await globalThis.crypto.subtle.deriveBits({
      name: 'PBKDF2',
      hash: 'SHA-256',
      salt,
      iterations: ITERATIONS,
    }, key, 256);
    return new Uint8Array(bits);
  }

  function validateCredentials({ email, password, displayName }, requiresName) {
    const normalizedEmail = typeof email === 'string' ? email.trim().toLowerCase() : '';
    const normalizedName = typeof displayName === 'string' ? displayName.trim() : '';
    if (normalizedEmail.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(normalizedEmail)) {
      throw new Error('Enter a valid email address.');
    }
    if (requiresName && (normalizedName.length < 2 || normalizedName.length > 60 || /[\u0000-\u001f]/.test(normalizedName))) {
      throw new Error('Name must be between 2 and 60 characters.');
    }
    if (typeof password !== 'string' || password.length < 6 || password.length > 128) {
      throw new Error('Use a password between 6 and 128 characters.');
    }
    return { email: normalizedEmail, displayName: normalizedName, password };
  }

  function publicUser(account) {
    return {
      id: account.id,
      email: account.email,
      handle: account.handle,
      displayName: account.displayName,
      role: 'student',
      skillLevel: account.skillLevel || 'beginner',
      learningGoal: account.learningGoal || '',
      visibility: 'private',
    };
  }

  async function saveAccount(credentials, user, storage = getStorage()) {
    const state = readState(storage);
    const salt = globalThis.crypto.getRandomValues(new Uint8Array(16));
    const hash = await passwordHash(credentials.password, salt);
    const existing = state.accounts[credentials.email];
    state.accounts[credentials.email] = {
      ...existing,
      id: user?.id || `offline-${globalThis.crypto.randomUUID()}`,
      email: credentials.email,
      displayName: user?.displayName || user?.display_name || credentials.displayName || 'Learner',
      handle: user?.handle || `offline-${globalThis.crypto.randomUUID().slice(0, 12)}`,
      salt: bytesToHex(salt),
      passwordHash: bytesToHex(hash),
      skillLevel: user?.skillLevel || 'beginner',
      learningGoal: user?.learningGoal || '',
      data: existing?.data || { enrolledCourseIds: [], progress: {}, bookmarkedCourseIds: [] },
    };
    state.activeEmail = credentials.email;
    writeState(storage, state);
    return publicUser(state.accounts[credentials.email]);
  }

  async function signUp(input, storage = getStorage()) {
    const credentials = validateCredentials(input, true);
    const state = readState(storage);
    if (state.accounts[credentials.email]) throw new Error('An offline account already uses this email.');
    return saveAccount(credentials, null, storage);
  }

  async function signIn(input, storage = getStorage()) {
    const credentials = validateCredentials(input, false);
    const state = readState(storage);
    const account = state.accounts[credentials.email];
    if (!account || credentials.password.length > 128) throw new Error('Email or password is incorrect.');
    const calculated = await passwordHash(credentials.password, hexToBytes(account.salt));
    const expected = hexToBytes(account.passwordHash);
    if (calculated.length !== expected.length) throw new Error('Email or password is incorrect.');
    let difference = 0;
    for (let index = 0; index < calculated.length; index += 1) difference |= calculated[index] ^ expected[index];
    if (difference !== 0) throw new Error('Email or password is incorrect.');
    state.activeEmail = credentials.email;
    writeState(storage, state);
    return publicUser(account);
  }

  function currentUser(storage = getStorage()) {
    const state = readState(storage);
    const account = state.activeEmail && state.accounts[state.activeEmail];
    return account ? publicUser(account) : null;
  }

  function signOut(storage = getStorage()) {
    const state = readState(storage);
    state.activeEmail = null;
    writeState(storage, state);
  }

  function activeAccount(storage) {
    const state = readState(storage);
    const account = state.activeEmail && state.accounts[state.activeEmail];
    if (!account) throw new Error('Sign in to use offline learning.');
    account.data ||= { enrolledCourseIds: [], progress: {}, bookmarkedCourseIds: [] };
    return { state, account };
  }

  function learningData(storage = getStorage()) {
    const { account } = activeAccount(storage);
    return JSON.parse(JSON.stringify(account.data));
  }

  function enroll(courseId, storage = getStorage()) {
    const { state, account } = activeAccount(storage);
    if (!account.data.enrolledCourseIds.includes(courseId)) account.data.enrolledCourseIds.push(courseId);
    writeState(storage, state);
  }

  function toggleBookmark(courseId, storage = getStorage()) {
    const { state, account } = activeAccount(storage);
    const bookmarks = account.data.bookmarkedCourseIds;
    const index = bookmarks.indexOf(courseId);
    if (index === -1) bookmarks.push(courseId);
    else bookmarks.splice(index, 1);
    writeState(storage, state);
    return index === -1;
  }

  function saveProgress(lessonId, progress, storage = getStorage()) {
    const { state, account } = activeAccount(storage);
    const previous = account.data.progress[lessonId] || {};
    account.data.progress[lessonId] = {
      ...previous,
      ...progress,
      status: previous.status === 'completed' ? 'completed' : progress.status || previous.status,
      updatedAt: new Date().toISOString(),
    };
    writeState(storage, state);
  }

  function guestLearningData(storage = getStorage()) {
    return JSON.parse(JSON.stringify(readGuestData(storage)));
  }

  function guestEnroll(courseId, storage = getStorage()) {
    const data = readGuestData(storage);
    if (!data.enrolledCourseIds.includes(courseId)) data.enrolledCourseIds.push(courseId);
    writeGuestData(storage, data);
  }

  function guestToggleBookmark(courseId, storage = getStorage()) {
    const data = readGuestData(storage);
    const index = data.bookmarkedCourseIds.indexOf(courseId);
    if (index === -1) data.bookmarkedCourseIds.push(courseId);
    else data.bookmarkedCourseIds.splice(index, 1);
    writeGuestData(storage, data);
    return index === -1;
  }

  function guestSaveProgress(lessonId, progress, storage = getStorage()) {
    const data = readGuestData(storage);
    const previous = data.progress[lessonId] || {};
    data.progress[lessonId] = {
      ...previous,
      ...progress,
      status: previous.status === 'completed' ? 'completed' : progress.status || previous.status,
      updatedAt: new Date().toISOString(),
    };
    writeGuestData(storage, data);
  }

  return {
    signUp, signIn, currentUser, signOut, saveAccount, learningData, enroll, toggleBookmark, saveProgress,
    guestLearningData, guestEnroll, guestToggleBookmark, guestSaveProgress,
  };
}));
