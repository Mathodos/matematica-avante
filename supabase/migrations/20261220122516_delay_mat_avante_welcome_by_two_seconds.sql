select cron.schedule('ma-auto-reply-welcome-worker', '1 second', 'select private.ma_process_auto_reply_welcome_queue();');
