"""the bones that make each person someone"""
FACES=dict(
 man=dict(eye=.88,almond=(.10,.03),face=dict(jaw=3.0,chinwide=2.0,chin=2.0,cheekbone=2.2,hollow=2.4,ridge=2.2,lips=-2.0,hump=1.0,long=.05,under=.8)),
 smith=dict(eye=.82,almond=(.12,.0),nose=(1.18,.80,1.0),uneven=1.8,face=dict(wide=.075,jaw=3.8,chinwide=3.2,ridge=3.4,wings=2.2,fold=1.8,hump=-1.0,tip=-1.0,cheekbone=2.0,jowl=1.0,under=1.5,browup=-1.2)),
 trader=dict(nose=(.58,1.02,1.08),eye=.86,almond=(.08,-.02),face=dict(wide=-.065,long=.11,hump=3.4,droop=1.8,hollow=3.0,temple=2.0,jaw=-2.0,chin=1.6,lips=-1.6,ridge=1.2,cheekbone=1.4,browup=1.4)),
 guard=dict(nose=(.92,.86,1.02),eye=.82,almond=(.13,.02),crooked=2.6,uneven=2.0,face=dict(wide=.035,long=.05,ridge=3.4,jaw=3.6,cheekbone=3.2,hollow=2.0,chin=2.6,chinwide=1.4,lips=-2.4,browup=-1.6,wings=.8,hump=1.6,temple=1.0)),
 priest=dict(nose=(.80,.84,.86),eye=.90,almond=(.06,-.05),face=dict(wide=.07,long=-.05,hollow=-3.6,jaw=1.0,jowl=2.4,chin=-2.4,fold=2.2,ridge=-1.2,browup=1.8,tip=1.6,wings=1.0,lips=-.6,under=1.6,brow=1.5)),
 gaffer=dict(almond=(.12,-.08),uneven=2.0,face=dict(wide=-.05,long=.06,hollow=3.4,temple=3.2,droop=3.0,hump=2.4,tip=1.6,under=3.0,fold=3.0,cheekbone=2.4,lips=-3.6,chin=2.6,jowl=1.6,ridge=1.6)),
 girl=dict(eye=.97,almond=(.08,.05),face=dict(cheekbone=2.4,hollow=1.8,jaw=1.6,hump=1.0,chin=1.0,lips=-1.0,browup=-.6)),
 maid=dict(almond=(.05,.02),face=dict(wide=.02,hollow=-1.6,tip=-1.0,cheekbone=.8,lips=.4,chin=-.6)),
 granny=dict(almond=(.10,-.10),uneven=1.9,face=dict(hollow=2.4,temple=2.2,droop=2.0,under=2.6,fold=2.6,jowl=2.4,lips=-3.0,cheekbone=1.6,hump=1.2)))

FACES.update(
 elfman=dict(uneven=.8,face=dict(cheekbone=1.4,hollow=1.4,chin=.8,ridge=.6)),
 elfwoman=dict(uneven=.7,face=dict(cheekbone=1.0,hollow=.8)),
 dwarfman=dict(uneven=1.9,crooked=1.2,face=dict(ridge=2.8,wings=2.4,tip=1.8,cheekbone=2.6,fold=2.2,under=1.6,jaw=1.6,hump=1.4,browup=-1.0)),
 dwarfwoman=dict(uneven=1.3,face=dict(wide=.03,cheekbone=2.2,wings=1.0,jaw=1.4,ridge=1.0,chin=.8)),
 halfman=dict(uneven=1.5,face=dict(wide=.03,hollow=-1.8,tip=1.4,wings=1.0,fold=1.6,under=1.0,browup=.8,jowl=1.0)),
 halfwoman=dict(uneven=1.1,face=dict(wide=.02,hollow=-1.4,tip=-.6,cheekbone=1.0,browup=.4)),
 orcman=dict(uneven=2.0,crooked=1.8,face=dict(ridge=3.0,wings=2.4,cheekbone=3.0,hollow=1.8,jaw=2.4,chinwide=2.4,fold=2.0,under=1.8,browup=-1.4)),
 orcwoman=dict(uneven=1.4,face=dict(ridge=1.4,cheekbone=2.4,hollow=1.2,jaw=1.6,chinwide=1.0,wings=1.0)))
# and the frame each has from the life they lead: wider, deeper, belly, neck, forearms
BUILD=dict(man=(.04,.035,0,.05,.07),smith=(.13,.12,.010,.17,.17),trader=(-.045,-.02,.012,-.04,-.05),guard=(.085,.08,0,.11,.09),priest=(.05,.13,.030,.06,-.03),gaffer=(-.07,-.07,-.004,-.07,-.10),
 girl=(.015,.01,0,.02,.04),maid=(-.02,-.01,0,-.02,0),granny=(.03,.05,.012,0,-.05))
def framed(P,k):
    """the same person, with that frame put on before anything they had already"""
    if k not in BUILD:return P
    wx,wy,be,nk,fa=BUILD[k];old=P.get('after')
    def body(o):
        from folk import broad,bull,arms
        o=arms(bull(broad(o,wx,wy,be),nk),fa);return old(o) if old else o
    body.__name__=getattr(old,'__name__','body');return dict(P,after=body)
