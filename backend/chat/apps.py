import os
import sys
import threading
import time

from django.apps import AppConfig

_started = False


def _scheduler_loop():
    """Checks every few seconds for scheduled messages and reminders that are due, so they go out
    even when nobody has the app open (the phone gets a push that rings and vibrates)."""
    from django.db import close_old_connections
    from .kandy_actions import process_due
    time.sleep(10)
    while True:
        try:
            process_due()
        except Exception as e:
            print('SCHEDULER ERROR:', repr(e), flush=True)
        finally:
            close_old_connections()
        time.sleep(10)


class ChatConfig(AppConfig):
    name = 'chat'

    def ready(self):
        global _started
        skip = {'migrate', 'makemigrations', 'collectstatic', 'shell', 'test', 'process_scheduled', 'check', 'createsuperuser'}
        if _started or os.environ.get('RUN_SCHEDULER') == '0' or (len(sys.argv) > 1 and sys.argv[1] in skip):
            return
        _started = True
        threading.Thread(target=_scheduler_loop, name='kandy-scheduler', daemon=True).start()
