from django.core.management.base import BaseCommand

from chat.kandy_actions import process_due


class Command(BaseCommand):
    help = "Send scheduled messages and reminders that are due (run every minute from a cron for exact timing)."

    def handle(self, *args, **opts):
        from django.core.cache import cache
        cache.delete('sched_tick')
        self.stdout.write(f"sent {process_due()}")
