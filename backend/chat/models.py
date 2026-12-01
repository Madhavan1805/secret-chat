import secrets

from django.db import models
from django.contrib.auth.models import AbstractUser
from django.utils import timezone


def short_uid():
    """Public id of a login session (safe to show in the devices list)."""
    return secrets.token_hex(6)


class CustomUser(AbstractUser):
    phone_number = models.CharField(max_length=15, unique=True, null=True, blank=True)
    profile_picture = models.ImageField(upload_to='profile_pics/', null=True, blank=True, max_length=255)
    profile_picture_old = models.URLField(blank=True, null=True)
    bio = models.CharField(max_length=255, blank=True, default="Available")
    is_online = models.BooleanField(default=False)
    last_seen = models.DateTimeField(auto_now=True)
    public_key = models.TextField(blank=True, null=True)
    typing_with = models.IntegerField(blank=True, null=True)
    birthday_month = models.PositiveSmallIntegerField(null=True, blank=True)     # no year: only day + month are kept
    birthday_day = models.PositiveSmallIntegerField(null=True, blank=True)
    birthday_wished_on = models.DateField(null=True, blank=True)                  # the day friends were last told
    auto_reply = models.CharField(max_length=200, blank=True, default='')        # 'busy / away' answer
    auto_reply_until = models.DateTimeField(null=True, blank=True)
    mood_emoji = models.CharField(max_length=8, blank=True, default='')
    mood_text = models.CharField(max_length=40, blank=True, default='')
    mood_at = models.DateTimeField(null=True, blank=True)            # a mood disappears after 24 hours
    banned_at = models.DateTimeField(null=True, blank=True)          # set when an admin bans the account
    ban_reason = models.CharField(max_length=200, blank=True, default='')

    # privacy settings
    PRIVACY_CHOICES = (('everyone', 'Everyone'), ('friends', 'Friends'), ('nobody', 'Nobody'))
    privacy_last_seen = models.CharField(max_length=10, choices=PRIVACY_CHOICES, default='everyone')   # last seen + online dot
    privacy_photo = models.CharField(max_length=10, choices=PRIVACY_CHOICES, default='everyone')       # profile photo
    read_receipts = models.BooleanField(default=True)                                                  # blue ticks
    totp_secret = models.CharField(max_length=40, blank=True, default='')       # 2-step verification (authenticator app)
    totp_enabled = models.BooleanField(default=False)
    is_verified = models.BooleanField(default=False)                 # blue tick given by an admin
    banned_until = models.DateTimeField(null=True, blank=True)       # temporary ban: lifted automatically after this time

    def __str__(self):
        return self.username


# ---------------------------------------- a user reporting another user (read by the admin page)
class Report(models.Model):
    reporter = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='reports_made')
    reported = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='reports_received')
    reason = models.CharField(max_length=40)
    details = models.CharField(max_length=500, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    resolved = models.BooleanField(default=False)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.reporter.username} reported {self.reported.username}"


# ---------------------------------------- feedback box: users write, the admin reads and answers
class Feedback(models.Model):
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='feedbacks')
    kind = models.CharField(max_length=12, default='idea')           # idea | bug | other
    text = models.CharField(max_length=1000)
    status = models.CharField(max_length=12, default='new')          # new | seen | done
    reply = models.CharField(max_length=500, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)
    replied_at = models.DateTimeField(null=True, blank=True)

    class Meta:
        ordering = ['-created_at']

    def __str__(self):
        return f"{self.user.username}: {self.text[:30]}"


# ---------------------------------------- one row per logged-in device (so a device can be signed out)
class DeviceSession(models.Model):
    key = models.CharField(max_length=40, primary_key=True)          # the token the app sends
    uid = models.CharField(max_length=12, unique=True, default=short_uid)
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='device_sessions')
    device_name = models.CharField(max_length=120, blank=True, default='')
    ip = models.GenericIPAddressField(null=True, blank=True)
    created = models.DateTimeField(auto_now_add=True)
    last_used = models.DateTimeField(default=timezone.now)

    def __str__(self):
        return f"{self.user.username} on {self.device_name or 'device'}"


# --------------------------------------------------------------- NEW: block
class Block(models.Model):
    blocker = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='blocking')
    blocked = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='blocked_by')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('blocker', 'blocked')

    def __str__(self):
        return f"{self.blocker.username} blocked {self.blocked.username}"


class Chat(models.Model):
    is_group = models.BooleanField(default=False)
    group_name = models.CharField(max_length=255, blank=True, null=True)
    group_icon = models.URLField(blank=True, null=True)
    participants = models.ManyToManyField(CustomUser, related_name='chats')
    theme = models.CharField(max_length=50, default='default')
    created_at = models.DateTimeField(auto_now_add=True)
    created_by = models.ForeignKey(CustomUser, on_delete=models.SET_NULL, null=True, blank=True,
                                   related_name='created_chats')            # NEW

    # group profile + admins (the creator is always an admin)
    group_description = models.TextField(blank=True, default='')
    group_photo = models.ImageField(upload_to='group_photos/', null=True, blank=True, max_length=255)
    admins = models.ManyToManyField(CustomUser, related_name='admin_of_chats', blank=True)
    announce_only = models.BooleanField(default=False)               # only admins can post
    is_self = models.BooleanField(default=False)                     # 'Saved messages': a private chat with yourself
    invite_code = models.CharField(max_length=24, null=True, blank=True, unique=True)   # group invite link

    # disappearing messages (server side, shared by everyone in the chat)
    disappearing_time = models.IntegerField(default=0)
    disappearing_started_at = models.DateTimeField(null=True, blank=True)   # NEW

    # LEGACY (unused now - locks live in ChatUserSetting, hashed)
    is_locked = models.BooleanField(default=False)
    chat_pin = models.CharField(max_length=4, blank=True, null=True)

    pinned_message = models.ForeignKey('Message', on_delete=models.SET_NULL, null=True, blank=True, related_name='+')   # shown to everyone

    def __str__(self):
        return self.group_name if self.is_group else f"Chat {self.id}"


# ------------------------------------- NEW: per-user chat settings (pin/mute/lock)
class ChatUserSetting(models.Model):
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='chat_settings')
    chat = models.ForeignKey(Chat, on_delete=models.CASCADE, related_name='user_settings')
    is_pinned = models.BooleanField(default=False)
    is_muted = models.BooleanField(default=False)
    muted_until = models.DateTimeField(null=True, blank=True)       # empty = muted until the user unmutes
    is_archived = models.BooleanField(default=False)
    pin_hash = models.CharField(max_length=128, blank=True, default='')
    unlocked_until = models.DateTimeField(null=True, blank=True)
    failed_attempts = models.IntegerField(default=0)
    blocked_until = models.DateTimeField(null=True, blank=True)
        # private wallpaper (only this user sees it)
    wallpaper_preset = models.CharField(max_length=20, blank=True, default='')
    wallpaper_image = models.ImageField(upload_to='wallpapers/', null=True, blank=True)
    tone = models.CharField(max_length=16, blank=True, default='')           # message sound for this chat ('' = default)
    call_tone = models.CharField(max_length=16, blank=True, default='')      # ringtone for calls from this person

    class Meta:
        unique_together = ('user', 'chat')

    @property
    def is_locked(self):
        return bool(self.pin_hash)

    def __str__(self):
        return f"{self.user.username} / chat {self.chat_id}"


class Message(models.Model):
    MESSAGE_TYPES = (
        ('text', 'Text'),
        ('image', 'Image'),
        ('video', 'Video'),
        ('audio', 'Audio/Voice Note'),
        ('document', 'Document'),
        ('location', 'Location'),
        ('system', 'System'),                                              # NEW
        ('poll', 'Poll'),
        ('expense', 'Expense'),
        ('album', 'Album'),
        ('live', 'Live location'),
        ('game', 'Game'),
        ('checklist', 'Checklist'),
    )
    STATUS_CHOICES = (
        ('sent', 'Sent (Single Tick)'),
        ('delivered', 'Delivered (Double Tick)'),
        ('read', 'Read (Blue Tick)'),
    )

    chat = models.ForeignKey(Chat, on_delete=models.CASCADE, related_name='messages', null=True, blank=True)
    sender = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='sent_messages')
    receiver = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='received_messages',
                                 null=True, blank=True)
    message_type = models.CharField(max_length=20, choices=MESSAGE_TYPES, default='text')

    content = models.TextField(blank=True, null=True)
    file_url = models.FileField(upload_to='chat_media/', blank=True, null=True, max_length=255)
    file_name = models.CharField(max_length=255, blank=True, null=True)    # NEW (documents)
    file_size = models.BigIntegerField(blank=True, null=True)              # NEW

    voice_note = models.FileField(upload_to='voice_notes/', blank=True, null=True, max_length=255)
    reply_to = models.ForeignKey('self', on_delete=models.SET_NULL, null=True, blank=True, related_name='replies')
    reactions = models.JSONField(default=dict, blank=True)
    is_screenshot = models.BooleanField(default=False)

    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='sent')

    is_deleted = models.BooleanField(default=False)
    deleted_for_sender = models.BooleanField(default=False)
    deleted_for_receiver = models.BooleanField(default=False)
    hidden_for = models.ManyToManyField(CustomUser, related_name='hidden_messages', blank=True)   # NEW

    edited_at = models.DateTimeField(null=True, blank=True)                # NEW
    forwarded = models.BooleanField(default=False)                         # NEW
    read_by = models.ManyToManyField(CustomUser, related_name='read_messages', blank=True)        # NEW (groups)
    starred_by = models.ManyToManyField(CustomUser, related_name='starred_messages', blank=True)
    # set when this message is a reply / reaction to somebody's status (shows a small preview card)
    status_ref = models.ForeignKey('Status', on_delete=models.SET_NULL, null=True, blank=True, related_name='+')

    # time capsule: the receiver only sees the content once this time has passed
    unlock_at = models.DateTimeField(null=True, blank=True)
    unlock_notified = models.BooleanField(default=False)
    # whisper (groups): only these members can read it, everybody else sees a placeholder
    whisper_to = models.ManyToManyField(CustomUser, related_name='whispers', blank=True)
    # locked message: the receiver must type the time it was sent (e.g. 1230) to read it
    time_lock = models.BooleanField(default=False)
    time_lock_relock = models.BooleanField(default=False)     # True: it locks again when the receiver leaves the chat

    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        # the chat screen, unread counts and the 'delivered' tick all filter on these
        indexes = [
            models.Index(fields=['chat', 'created_at'], name='msg_chat_created_idx'),
            models.Index(fields=['receiver', 'status'], name='msg_recv_status_idx'),
        ]

    def __str__(self):
        return f"{self.sender.username}: {self.content[:20] if self.content else self.message_type}"

class Poll(models.Model):
    message = models.OneToOneField(Message, on_delete=models.CASCADE, related_name='poll')
    question = models.CharField(max_length=300)
    multiple = models.BooleanField(default=False)
    closed = models.BooleanField(default=False)
    event_at = models.DateTimeField(null=True, blank=True)            # set => this poll is an event (RSVP)
    event_place = models.CharField(max_length=100, blank=True, default='')


class PollOption(models.Model):
    poll = models.ForeignKey(Poll, on_delete=models.CASCADE, related_name='options')
    text = models.CharField(max_length=100)
    position = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ['position', 'id']


class PollVote(models.Model):
    option = models.ForeignKey(PollOption, on_delete=models.CASCADE, related_name='votes')
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='poll_votes')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('option', 'user')


class ScheduledMessage(models.Model):
    chat = models.ForeignKey(Chat, on_delete=models.CASCADE, related_name='scheduled_messages')
    sender = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='scheduled_messages')
    content = models.TextField()
    send_at = models.DateTimeField(db_index=True)
    sent = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)


class TimeUnlock(models.Model):
    """The receiver typed the right time for a locked message."""
    message = models.ForeignKey(Message, on_delete=models.CASCADE, related_name='time_unlocks')
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='time_unlocks')
    unlocked_at = models.DateTimeField(default=timezone.now)

    class Meta:
        unique_together = ('message', 'user')


class NoteLike(models.Model):
    """A friend double-tapped a note: one like per person per note."""
    note = models.ForeignKey('Note', on_delete=models.CASCADE, related_name='likes')
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='note_likes')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('note', 'user')


class Reminder(models.Model):
    """'Remind us': at remind_at a reminder line is posted into the chat and pushed to everybody in it."""
    chat = models.ForeignKey(Chat, on_delete=models.CASCADE, related_name='reminders')
    creator = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='reminders')
    message = models.ForeignKey(Message, on_delete=models.SET_NULL, null=True, blank=True, related_name='+')
    text = models.CharField(max_length=200)
    remind_at = models.DateTimeField(db_index=True)
    fired = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)


class Expense(models.Model):
    """A shared expense posted in a chat. Split equally between the picked members."""
    message = models.OneToOneField(Message, on_delete=models.CASCADE, related_name='expense')
    title = models.CharField(max_length=80)
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    payer = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='+')
    created_at = models.DateTimeField(auto_now_add=True)


class ExpenseShare(models.Model):
    expense = models.ForeignKey(Expense, on_delete=models.CASCADE, related_name='shares')
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='expense_shares')
    amount = models.DecimalField(max_digits=10, decimal_places=2)
    paid = models.BooleanField(default=False)

    class Meta:
        unique_together = ('expense', 'user')


class CallHistory(models.Model):
    CALL_TYPES = (('audio', 'Audio'), ('video', 'Video'))
    STATUS = (
        ('ringing', 'Ringing'),                                            # NEW
        ('ongoing', 'Ongoing'),                                            # NEW
        ('missed', 'Missed'),
        ('completed', 'Completed'),
        ('declined', 'Declined'),
    )
    caller = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='calls_made')
    receiver = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='calls_received')
    call_type = models.CharField(max_length=10, choices=CALL_TYPES)
    status = models.CharField(max_length=20, choices=STATUS, default='ringing')
    started_at = models.DateTimeField(auto_now_add=True)
    answered_at = models.DateTimeField(null=True, blank=True)              # NEW
    ended_at = models.DateTimeField(null=True, blank=True)                 # NEW
    duration = models.IntegerField(default=0)
    hidden_for_caller = models.BooleanField(default=False)               # call log deleted by the caller (the other side keeps theirs)
    hidden_for_receiver = models.BooleanField(default=False)

    def __str__(self):
        return f"{self.caller.username} -> {self.receiver.username} ({self.status})"


class ChatRequest(models.Model):
    STATUS_CHOICES = (
        ('pending', 'Pending'),
        ('accepted', 'Accepted'),
        ('declined', 'Declined'),
    )
    sender = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='sent_requests')
    receiver = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='received_requests')
    status = models.CharField(max_length=20, choices=STATUS_CHOICES, default='pending')
    message = models.CharField(max_length=200, blank=True, default='')       # the one hello that comes with a request
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('sender', 'receiver')

    def __str__(self):
        return f"{self.sender.username} -> {self.receiver.username} ({self.status})"


# ====================================================================== STATUS
class Status(models.Model):
    PRIVACY_CHOICES = (
        ('all', 'All friends'),
        ('close', 'Close friends only'),
        ('except', 'All friends except...'),
        ('only', 'Only share with...'),
    )
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='statuses')
    media_file = models.FileField(upload_to='status_media/', max_length=255)
    media_type = models.CharField(max_length=10, default='image')  # 'image' or 'video'
    caption = models.CharField(max_length=300, blank=True, default='')            # NEW
    privacy = models.CharField(max_length=10, choices=PRIVACY_CHOICES, default='all')   # NEW
    # for privacy 'except' = friends who must NOT see it, for 'only' = the only friends who can
    privacy_users = models.ManyToManyField(CustomUser, related_name='+', blank=True)
    # optional song on a photo status: an audio file the owner picked from the phone
    music_file = models.FileField(upload_to='status_music/', max_length=255, null=True, blank=True)
    music_title = models.CharField(max_length=80, blank=True, default='')
    music_artist = models.CharField(max_length=60, blank=True, default='')
    music_url = models.URLField(max_length=500, blank=True, default='')          # or a searched song (30 s preview)
    music_start = models.PositiveIntegerField(default=0)                          # the chosen part of the song, in seconds
    music_len = models.PositiveIntegerField(default=30)
    created_at = models.DateTimeField(auto_now_add=True)


# ------------------------------------- Instagram-style note: one short line friends see for 24 hours
class Note(models.Model):
    user = models.OneToOneField(CustomUser, on_delete=models.CASCADE, related_name='note')
    text = models.CharField(max_length=60, blank=True, default='')
    music_file = models.FileField(upload_to='note_music/', max_length=255, null=True, blank=True)
    music_title = models.CharField(max_length=80, blank=True, default='')
    music_artist = models.CharField(max_length=60, blank=True, default='')
    music_url = models.URLField(max_length=500, blank=True, default='')          # or a searched song (30 s preview)
    music_start = models.PositiveIntegerField(default=0)                          # the chosen part of the song, in seconds
    music_len = models.PositiveIntegerField(default=30)
    created_at = models.DateTimeField(default=timezone.now)          # reset whenever the note is edited

    def __str__(self):
        return f"note of {self.user.username}"


# ------------------------------------- who viewed a status (+ like / emoji reaction)
class StatusView(models.Model):
    status = models.ForeignKey(Status, on_delete=models.CASCADE, related_name='views')
    viewer = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='status_views')
    viewed_at = models.DateTimeField(auto_now_add=True)
    liked = models.BooleanField(default=False)                                    # NEW
    reaction = models.CharField(max_length=16, blank=True, default='')            # NEW
    # the single chat line that shows this viewer's LATEST reaction (replaced on every new reaction)
    reaction_message = models.ForeignKey('Message', on_delete=models.SET_NULL, null=True, blank=True,
                                         related_name='+')

    class Meta:
        unique_together = ('status', 'viewer')


# ------------------------------------- people whose statuses I muted (hidden under "Muted updates")
class StatusMute(models.Model):
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='status_mutes')
    muted = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='status_muted_by')

    class Meta:
        unique_together = ('user', 'muted')


# ------------------------------------- NEW: Close Friends list (like Instagram)
class CloseFriend(models.Model):
    owner = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='close_friends')
    friend = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='close_friend_of')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('owner', 'friend')

    def __str__(self):
        return f"{self.owner.username} -> {self.friend.username} (close friend)"


# ------------------------------------------- forgot-password one-time codes
class PasswordResetOTP(models.Model):
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='reset_otps')
    code_hash = models.CharField(max_length=128)          # the 6-digit code is stored hashed
    created_at = models.DateTimeField(auto_now_add=True)
    expires_at = models.DateTimeField()
    attempts = models.IntegerField(default=0)
    used = models.BooleanField(default=False)

    def __str__(self):
        return f"reset code for {self.user.username} ({'used' if self.used else 'open'})"


class Album(models.Model):
    """A shared photo album posted in a chat. Everybody in the chat can add photos; it vanishes after expires_at."""
    message = models.OneToOneField(Message, on_delete=models.CASCADE, related_name='album')
    title = models.CharField(max_length=60)
    expires_at = models.DateTimeField(db_index=True)
    purged = models.BooleanField(default=False)


class AlbumPhoto(models.Model):
    album = models.ForeignKey(Album, on_delete=models.CASCADE, related_name='photos')
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='album_photos')
    file = models.ImageField(upload_to='albums/', max_length=255)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['created_at', 'id']


class LiveLocation(models.Model):
    """'Share live location' for a while: the sender's phone keeps posting new coordinates."""
    message = models.OneToOneField(Message, on_delete=models.CASCADE, related_name='live')
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='live_locations')
    lat = models.FloatField()
    lng = models.FloatField()
    updated_at = models.DateTimeField(default=timezone.now)
    expires_at = models.DateTimeField()
    stopped = models.BooleanField(default=False)


class Game(models.Model):
    """A small game played inside a 1-to-1 chat: tic-tac-toe ('ttt') or rock-paper-scissors ('rps')."""
    message = models.OneToOneField(Message, on_delete=models.CASCADE, related_name='game')
    kind = models.CharField(max_length=8)
    starter = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='games_started')
    opponent = models.ForeignKey(CustomUser, on_delete=models.CASCADE, null=True, blank=True, related_name='games_joined')   # empty in group games
    board = models.CharField(max_length=20, blank=True, default='')       # ttt: 9 chars of x o . ; rps: unused
    picks = models.JSONField(default=dict, blank=True)                     # rps: {user_id: 'rock'|'paper'|'scissors'}
    turn = models.ForeignKey(CustomUser, on_delete=models.SET_NULL, null=True, blank=True, related_name='+')
    winner = models.ForeignKey(CustomUser, on_delete=models.SET_NULL, null=True, blank=True, related_name='+')
    finished = models.BooleanField(default=False)
    draw = models.BooleanField(default=False)
    state = models.JSONField(default=dict, blank=True)                     # group games: secret / picks / spin result


class Question(models.Model):
    """'Ask me anything': a friend asks anonymously, the owner answers, answered ones show on the profile."""
    to_user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='questions')
    from_user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='questions_asked')   # never sent to anybody
    text = models.CharField(max_length=300)
    answer = models.CharField(max_length=500, blank=True, default='')
    answered_at = models.DateTimeField(null=True, blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']


class Checklist(models.Model):
    """A shared to-do list inside a chat: everybody in the chat can tick items and add new ones."""
    message = models.OneToOneField(Message, on_delete=models.CASCADE, related_name='checklist')
    title = models.CharField(max_length=80)


class ChecklistItem(models.Model):
    checklist = models.ForeignKey(Checklist, on_delete=models.CASCADE, related_name='items')
    text = models.CharField(max_length=120)
    done = models.BooleanField(default=False)
    done_by = models.ForeignKey(CustomUser, on_delete=models.SET_NULL, null=True, blank=True, related_name='+')
    position = models.PositiveSmallIntegerField(default=0)

    class Meta:
        ordering = ['position', 'id']


class OnlineWatch(models.Model):
    """'Tell me when <target> is next online' (one time: it is removed after the push)."""
    watcher = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='online_watches')
    target = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='watched_by')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        unique_together = ('watcher', 'target')


class Activity(models.Model):
    """What shows in the bell like Instagram's activity: follow accepted, unfollowed you, liked your note / status."""
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='activities')
    actor = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='+')
    kind = models.CharField(max_length=20)            # follow_accept | unfollow | note_like | status_like
    ref = models.PositiveIntegerField(default=0)      # status id for status_like
    created_at = models.DateTimeField(default=timezone.now)
    is_read = models.BooleanField(default=False)

    class Meta:
        ordering = ['-created_at']
        indexes = [models.Index(fields=['user', '-created_at'])]


# ------------------------------------- custom stickers (made from the user's own photos)
class Sticker(models.Model):
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='stickers')
    image = models.ImageField(upload_to='stickers/', max_length=255)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']


# ------------------------------------- broadcast list: one message to many friends, each gets a normal 1:1 chat message
class BroadcastList(models.Model):
    owner = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='broadcast_lists')
    name = models.CharField(max_length=40)
    recipients = models.ManyToManyField(CustomUser, related_name='+', blank=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']


# ------------------------------------- admin announcement shown to every user once
class Announcement(models.Model):
    title = models.CharField(max_length=80, blank=True, default='')
    text = models.CharField(max_length=500)
    created_by = models.ForeignKey(CustomUser, on_delete=models.SET_NULL, null=True, blank=True, related_name='+')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']


# ------------------------------------- quick replies: type /shortcut in a chat to insert the saved text
class QuickReply(models.Model):
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='quick_replies')
    shortcut = models.CharField(max_length=20)
    text = models.CharField(max_length=500)

    class Meta:
        unique_together = ('user', 'shortcut')
        ordering = ['shortcut']


# ------------------------------------- everything an admin does is written here (who, what, to whom)
class AdminLog(models.Model):
    admin = models.ForeignKey(CustomUser, on_delete=models.SET_NULL, null=True, blank=True, related_name='+')
    admin_name = models.CharField(max_length=150)
    action = models.CharField(max_length=40)
    target_id = models.IntegerField(null=True, blank=True)
    target_name = models.CharField(max_length=150, blank=True, default='')
    detail = models.CharField(max_length=300, blank=True, default='')
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['-created_at']


# ------------------------------------- words that cannot be sent in messages
class BannedWord(models.Model):
    word = models.CharField(max_length=40, unique=True)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['word']


# ------------------------------------- small key/value switches (maintenance mode)
class AppSetting(models.Model):
    key = models.CharField(max_length=40, unique=True)
    value = models.TextField(blank=True, default='')


# ---------------------------------------- Reels: short vertical videos (friends only, or everyone)
def reel_upload_to(instance, filename):
    import uuid
    ext = (filename.rsplit('.', 1)[-1] if '.' in filename else 'mp4').lower()[:5]
    return f"reels/{uuid.uuid4().hex}.{ext}"


class Reel(models.Model):
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='reels')
    video = models.FileField(upload_to=reel_upload_to, max_length=255)
    caption = models.CharField(max_length=200, blank=True, default='')
    audience = models.CharField(max_length=8, default='friends')      # friends | all
    duration = models.FloatField(default=0)
    views = models.PositiveIntegerField(default=0)
    hidden = models.BooleanField(default=False)                       # hidden after 3 different people reported it
    created_at = models.DateTimeField(auto_now_add=True, db_index=True)

    class Meta:
        ordering = ['-id']


class ReelLike(models.Model):
    reel = models.ForeignKey(Reel, on_delete=models.CASCADE, related_name='likes')
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='+')

    class Meta:
        unique_together = ('reel', 'user')


class ReelComment(models.Model):
    reel = models.ForeignKey(Reel, on_delete=models.CASCADE, related_name='comments')
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='+')
    text = models.CharField(max_length=300)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['id']


class ReelReport(models.Model):
    reel = models.ForeignKey(Reel, on_delete=models.CASCADE, related_name='reports')
    user = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='+')

    class Meta:
        unique_together = ('reel', 'user')


class ScheduledItem(models.Model):
    """A message Kandy will send later on the owner's behalf, or a reminder for the owner. Created only after the user confirms."""
    KINDS = (('message', 'Message'), ('reminder', 'Reminder'))
    owner = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='scheduled_items')
    kind = models.CharField(max_length=10, choices=KINDS, default='message')
    receiver = models.ForeignKey(CustomUser, on_delete=models.CASCADE, related_name='+', null=True, blank=True)
    text = models.CharField(max_length=1000)
    send_at = models.DateTimeField(db_index=True)
    sent = models.BooleanField(default=False)
    failed = models.BooleanField(default=False)
    created_at = models.DateTimeField(auto_now_add=True)

    class Meta:
        ordering = ['send_at']
