// What changed in each update, newest first. The "What's new" page in Profile shows this list.
// Add a new entry on top (with a new id) for every release.
export const CHANGELOG = [
  {
    id: '2026-12-01b', date: '1 Dec 2026', title: 'Chat touches',
    items: [
      '⬇️ A round button takes you to the newest message, with a count of what you missed',
      '↩️ Deleted a message by mistake? Tap Undo or shake your phone within 6 seconds',
      '✔️ Ticks pop and glow blue when your message is seen',
      '❤️ Double-tap a message for a big heart',
      '✨ Your new messages catch the light as they arrive',
      '🌈 Status rings are colourful and turn while there is something new',
      '🎙️ Hold the mic to record, let go to send, slide left to cancel',
      '🔮 Pull to refresh now spins Kandy\'s orb',
    ],
  },
  {
    id: '2026-12-01', date: '1 Dec 2026', title: 'Chatzy feels alive',
    items: [
      '💨 Delete a message and it crumbles to dust',
      '😂 Reactions fly from the bar and land on the message',
      '🎆 Fireworks for New Year, Diwali and Pongal, hearts for "I love you", confetti for birthdays',
      '🖼️ A friend\'s photo glides from the chat list into the chat, and back',
      '🔓 The padlock opens when you unlock a chat',
      '🧊 Frosted-glass top bar: chats scroll under it',
      '🌌 The default chat background drifts with slow colour',
      '🎙️ Voice note bars dance while playing',
      '🟢 Online dots breathe, unread badges bounce, buttons press down and tick on phones',
      '🎨 Kandy\'s orb changes mood: cool when thinking, pink when happy, red on errors',
      '⏳ Shimmering placeholders while your chats load',
    ],
  },
  {
    id: '2026-11-30b', date: '30 Nov 2026', title: 'Chatzy now glides',
    items: [
      '👆 Swipe a chat left for options or right to select, and swipe a message right to reply',
      '🖼️ Photos grow out of the chat when you open them',
      '✈️ Send button flies, new messages rise from the bar, and typing shows dancing dots',
      '⬇️ Pull down on your chats to refresh',
      '❤️ Hearts burst in Reels, calls ripple while ringing, Kandy\'s orb breathes when she talks',
      '🎨 Change the theme and it spreads out from where you tapped',
      '🎉 Confetti for new accounts, scheduled messages and reminders',
      '⏰ Kandy reminders ring your phone even when the app is closed',
    ],
  },
  {
    id: '2026-11-30', date: '30 Nov 2026', title: 'Kandy can run your app',
    items: [
      '🧭 Ask Kandy to open a chat, a page, change the theme or the display size',
      '✉️ Say "send Ravi good morning" and Kandy sends it after you tap Confirm',
      '📞 Ask Kandy to call a friend, voice or video',
      '⏰ Schedule messages and set reminders, see them under ⋮ Scheduled',
      '📰 Kandy catches you up on messages you missed',
    ],
  },
  {
    id: '2026-11-21', date: '21 Nov 2026', title: 'Cleaner chats, calls and Reels',
    items: [
      '🗂️ Kandy keeps your old chats: use the ⋮ menu for New chat and Chat history, like ChatGPT',
      '📎 Send Kandy a picture or a text file and ask about it',
      '✨ Kandy, your AI friend, has a glowing button on the Home page, above the feedback button',
      '🎙️ Kandy Live opens as a small panel at the bottom of the chat, so you can still read the text',
      '🟢 A ring shows around a friend\'s photo, one arc for each status, and tapping the photo opens their status',
      '🗑️ Press and hold chats to select many, then clear them or unfriend',
      '📞 Delete calls from your call history, one by one or clear all',
      '🔎 Search friends right from the Messages page',
      '🎬 New Reels look, and you can share a reel with your friends in chat',
      '✨ New sign-up flow with a welcome pop-up, and a tidier login page',
    ],
  },
  {
    id: '2026-11-19', date: '19 Nov 2026', title: 'Reels and broadcast media',
    items: [
      '🎬 Reels: swipe through short videos from your friends and Discover, post your own, like and comment',
      '▶️ Discover also mixes in YouTube Shorts, so there is always something new to watch',
      '📢 Broadcast lists can now send photos, videos and files',
      '🎵 Song search finds many more songs, and you can pick any part of a full song from your phone',
      '⌨️ The keyboard stays open after you tap Send',
    ],
  },
  {
    id: '2026-11-18', date: '18 Nov 2026', title: 'Feedback, birthdays and updates',
    items: [
      '📝 Feedback box: send ideas or problems to the Chatzy team and read their reply',
      '🎂 Birthdays now pop up like a message banner, with a quick Wish button',
      '🔄 When a new version is ready, a pop-up asks you to update',
      '🖼️ Tap your own profile photo to view it full size',
    ],
  },
  {
    id: '2026-11-05', date: '5 Nov 2026', title: 'Calls, new menu and display size',
    items: [
      '📞 Voice and video calls, Instagram style: new call screen, mute, camera flip, group calls',
      '💬 Missed calls and call duration show in the chat',
      '😍 New message menu with reactions, a preview and action buttons',
      '🌧️ Hold any emoji, even your own custom ones, and it rains on both screens',
      '👀 See who reacted to a message, with a tab for each emoji',
      '📱 Display size in Profile makes the whole app bigger or smaller',
    ],
  },
  {
    id: '2026-11-04', date: '4 Nov 2026', title: 'Avatars and online pop-up',
    items: [
      '🎨 Pick a cartoon avatar for your profile photo',
      '👥 Tap a group or member photo to view it full size',
      '🟢 A cute pop-up when a friend comes online',
      '🖼️ Photo albums open in a gallery: swipe, select and download',
    ],
  },
];

export const LATEST_UPDATE = CHANGELOG[0].id;
const SEEN_KEY = 'changelog_seen';
export const hasUnseenUpdate = () => { try { return localStorage.getItem(SEEN_KEY) !== LATEST_UPDATE; } catch (e) { return false; } };
export const markUpdateSeen = () => { try { localStorage.setItem(SEEN_KEY, LATEST_UPDATE); } catch (e) { /* ignore */ } };
