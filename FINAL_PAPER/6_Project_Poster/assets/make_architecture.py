"""Draws the MarkSure architecture/workflow diagram (poster box 06). Run: python make_architecture.py"""
import matplotlib; matplotlib.use("Agg")
import matplotlib.pyplot as plt
from matplotlib.patches import FancyBboxPatch, FancyArrowPatch
from pathlib import Path

WCM, HCM = 12.5, 4.7
fig = plt.figure(figsize=(WCM/2.54, HCM/2.54), dpi=300); ax = fig.add_axes([0,0,1,1])
U = 100/WCM            # x units per cm
ax.set_xlim(0,100); ax.set_ylim(0,HCM*U); ax.axis("off")
FS = 8.2
def box(x,y,w,h,text,fc,fs=FS,bold=False):
    ax.add_patch(FancyBboxPatch((x,y),w,h,boxstyle="round,pad=0.0,rounding_size=1.0",fc=fc,ec="#444",lw=0.8))
    ax.text(x+w/2,y+h/2,text,ha="center",va="center",fontsize=fs,fontweight="bold" if bold else "normal",linespacing=1.1,color="#111")
def arrow(x1,y1,x2,y2):
    ax.add_patch(FancyArrowPatch((x1,y1),(x2,y2),arrowstyle="-|>",mutation_scale=6,lw=0.8,color="#333"))
rows = [0.56,0.56,0.86,0.56,0.56,0.7]   # cm, top to bottom
gap = (HCM - 0.1 - sum(rows)) / (len(rows)-1)
y = (HCM-0.05)*U; ys=[]
for r in rows:
    y -= r*U; ys.append((y, r*U)); y -= gap*U
(y1,h1),(y2,h2),(y3,h3),(y4,h4),(y5,h5),(y6,h6) = ys
box(0.5,y1,99,h1,"React web client: student, staff, examiner, public verifier","#e6f4e6",bold=True)
box(0.5,y2,99,h2,"Express REST API: JWT login, role checks, validation, rate limits","#e8e8fa",bold=True)
bw=32.0
for i,(t,s) in enumerate([("Rule engine","grading, grace,\nSGPA, revaluation"),("Scrutiny checks","exact + statistical\nchecks before release"),("Early warning","logistic model,\nexact explanations")]):
    x=0.5+i*(bw+1.2)
    box(x,y3,bw,h3,t+"\n"+s,"#fdebd6",fs=7.4)
box(0.5,y4,48.5,h4,"Audit ledger: SHA-256 hash chain","#fbe3e3",bold=True)
box(51,y4,48.5,h4,"Ed25519 signed grade cards + QR","#fbe3e3",bold=True)
box(0.5,y5,99,h5,"PostgreSQL database (auto-migrated)","#eeeeee",bold=True)
for ya,yb in [(y1,y2+h2),(y2,y3+h3),(y3,y4+h4),(y4,y5+h5)]: arrow(50,ya,50,yb)
steps=["Marks\nentry","Process","Scrutiny\n+ approve","Publish\n(signed)","Revalue","Re-issue\nv+1","Verify\n(QR)"]
bw2=12.6; g=(99-7*bw2)/6
for i,t in enumerate(steps):
    x=0.5+i*(bw2+g)
    box(x,y6,bw2,h6,t,"#fff6d6",fs=7.0)
    if i: arrow(x-g,y6+h6/2,x,y6+h6/2)
out = Path(__file__).with_name("architecture_tiers.png"); fig.savefig(out, facecolor="white"); print(out)
