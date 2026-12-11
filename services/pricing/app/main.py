from datetime import date
from decimal import Decimal, ROUND_HALF_UP
from fastapi import FastAPI
from pydantic import BaseModel, Field

app=FastAPI(title="TripSphere Pricing Service",version="1.0.0")
class QuoteRequest(BaseModel):
    nightly_rate: Decimal = Field(gt=0)
    nights: int = Field(gt=0,le=365)
    occupancy_percent: int = Field(default=70,ge=0,le=100)
    discount_percent: Decimal = Field(default=Decimal("0"),ge=0,le=80)
    tax_percent: Decimal = Field(default=Decimal("12"),ge=0,le=100)
    currency: str = Field(default="INR",min_length=3,max_length=3)
@app.get("/health")
def health(): return {"status":"ok","service":"pricing"}
@app.post("/quote")
def quote(v:QuoteRequest):
    occupancy_factor=Decimal("1.15") if v.occupancy_percent>=90 else Decimal("1.05") if v.occupancy_percent>=75 else Decimal("1")
    subtotal=(v.nightly_rate*Decimal(v.nights)*occupancy_factor).quantize(Decimal("0.01"),rounding=ROUND_HALF_UP)
    discount=(subtotal*v.discount_percent/Decimal("100")).quantize(Decimal("0.01"),rounding=ROUND_HALF_UP)
    taxable=subtotal-discount
    tax=(taxable*v.tax_percent/Decimal("100")).quantize(Decimal("0.01"),rounding=ROUND_HALF_UP)
    total=(taxable+tax).quantize(Decimal("0.01"),rounding=ROUND_HALF_UP)
    return {"currency":v.currency.upper(),"nights":v.nights,"subtotal":str(subtotal),"discount":str(discount),"tax":str(tax),"total":str(total),"pricing_rule":"occupancy uplift: 15% at >=90%, 5% at >=75%, otherwise 0%"}
