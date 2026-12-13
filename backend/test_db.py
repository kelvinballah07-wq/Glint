
from config.settings import Config
import pymysql

try:
    print("Connecting to TiDB Cloud...")

    connection = pymysql.connect(
        host=Config.DB_HOST,
        port=Config.DB_PORT,
        user=Config.DB_USER,
        password=Config.DB_PASSWORD,
        database=Config.DB_NAME,
        charset="utf8mb4",
        ssl_ca=Config.DB_SSL_CA,
        ssl_verify_cert=True,
        ssl_verify_identity=True,
        connect_timeout=15
    )

    print("SUCCESS: Connected to TiDB Cloud!")

    with connection.cursor() as cursor:
        cursor.execute("SELECT DATABASE(), VERSION()")
        print("Database information:", cursor.fetchone())

        cursor.execute("SELECT COUNT(*) FROM users")
        print("Total users:", cursor.fetchone()[0])

        cursor.execute("SELECT COUNT(*) FROM posts")
        print("Total posts:", cursor.fetchone()[0])

    connection.close()
    print("Connection closed successfully.")

except Exception as error:
    print("DATABASE CONNECTION FAILED:")
    print(type(error).__name__, error)
