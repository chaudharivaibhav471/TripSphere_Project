from fastapi.testclient import TestClient
from app.main import app
client=TestClient(app)
def test_quote_calculates_total():
    r=client.post('/quote',json={'nightly_rate':'1000.00','nights':2,'tax_percent':'10','discount_percent':'0','occupancy_percent':50})
    assert r.status_code==200
    assert r.json()['total']=='2200.00'
def test_rejects_negative_nights():
    r=client.post('/quote',json={'nightly_rate':'1000','nights':-1})
    assert r.status_code==422
