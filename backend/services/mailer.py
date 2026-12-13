import smtplib
from email.message import EmailMessage
from flask import current_app

def send_mail(to, subject, body):
    c = current_app.config
    if not c["MAIL_HOST"]:
        print(f"\n[DEV MAIL] To: {to}\nSubject: {subject}\n{body}\n")  # no SMTP configured: print instead
        return
    msg = EmailMessage()
    msg["From"], msg["To"], msg["Subject"] = c["MAIL_FROM"], to, subject
    msg.set_content(body)
    with smtplib.SMTP(c["MAIL_HOST"], c["MAIL_PORT"]) as s:
        s.starttls()
        if c["MAIL_USER"]:
            s.login(c["MAIL_USER"], c["MAIL_PASSWORD"])
        s.send_message(msg)
