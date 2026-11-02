from flask import Flask
from flask_cors import CORS
from dotenv import load_dotenv


def create_app():
    load_dotenv()
    app = Flask(__name__)
    CORS(app)

    from .m1_users import bp as m1
    from .m2_inventory import bp as m2
    from .m3_sales import bp as m3
    from .m4_chatbot import bp as m4
    from .m5_analytics import bp as m5

    for bp in (m1, m2, m3, m4, m5):
        app.register_blueprint(bp)

    return app
