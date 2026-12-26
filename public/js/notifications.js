const PREF_KEY = 'krikbuzz_wicket_alerts';

export function isSupported() {
  return typeof window !== 'undefined' && 'Notification' in window;
}

export function isEnabled() {
  if (!isSupported()) return false;
  try {
    return localStorage.getItem(PREF_KEY) === 'true' && Notification.permission === 'granted';
  } catch {
    return false;
  }
}

export async function toggleWicketAlerts() {
  if (!isSupported()) {
    return { enabled: false, message: 'Browser notifications are not supported on this device.' };
  }
  if (isEnabled()) {
    localStorage.setItem(PREF_KEY, 'false');
    return { enabled: false, message: 'Wicket alerts muted.' };
  }
  let permission = Notification.permission;
  if (permission === 'default') {
    permission = await Notification.requestPermission();
  }
  if (permission !== 'granted') {
    localStorage.setItem(PREF_KEY, 'false');
    return { enabled: false, message: 'Notification permission was denied.' };
  }
  localStorage.setItem(PREF_KEY, 'true');
  return { enabled: true, message: 'Wicket alerts enabled! We will ping you on every wicket.' };
}

export function notifyWicket(ball, scorecard) {
  if (!isEnabled()) return;
  try {
    const title = `WICKET! ${scorecard.battingTeam} ${scorecard.runs}/${scorecard.wickets}`;
    const body = `${ball.dismissedBatter || ball.batsman} (${ball.wicketType || 'out'}) b ${ball.bowler} · ${scorecard.overs} ov`;
    new Notification(title, {
      body,
      icon: '/icon.svg',
      tag: `wicket-${ball.seq}`,
      renotify: false,
    });
  } catch {
    // Some browsers require service worker registration for Notification()
  }
}
