from django.db import migrations, models


class Migration(migrations.Migration):

    dependencies = [('chat', '0043_scheduled_item')]

    operations = [
        migrations.AddIndex(model_name='message', index=models.Index(fields=['chat', 'created_at'], name='msg_chat_created_idx')),
        migrations.AddIndex(model_name='message', index=models.Index(fields=['receiver', 'status'], name='msg_recv_status_idx')),
    ]
