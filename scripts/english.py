"""Join the English branch to the existing bank without altering recognition."""
import csv
import json
import re
from pathlib import Path

# Reviewed short and ambiguous first glosses. Keep the visual sense in the prompt.
corrections = {
    "犬":"dog","蜜柑":"mandarin orange","白骨":"bleached bone","赤飯":"red bean rice","稲穂":"ear of rice",
    "人間像":"human figure","お八つ":"afternoon snack","水秤":"water level","撮る":"to take a photo",
    "冠":"court cap","縄文":"cord pattern","西比利亜":"Siberia sponge cake","締め":"hot pot finishing dish","テロップ":"caption generator","そぼろ":"seasoned mince","硬派":"traditionalist","追っかけ":"celebrity fan","散らし":"chirashi sushi","中継ぎ":"tea caddy","袍":"court robe","壺":"jar","鍾":"bronze jar","笙":"shō mouth organ","御目出糖":"sweet red bean rice","鐶":"kettle lifting ring","笈":"pilgrim’s pack","磬":"bowl bell","国民宿舎":"public lodge","ラッキーゾーン":"shortened outfield","待合":"tea ceremony waiting area","プリン":"dark hair roots","大文字":"Daimonji bonfire",
    "缶":"beverage can","一匹":"small animal","豆汁":"soybean paste","書房":"study room",
    "側":"watch case","体型":"body shape","原":"grassy plain","ベース":"baseball base",
    "源":"river source","ムーブメント":"clock movement","レンジ":"kitchen range",
    "土":"soil","文字":"printed character","ウェイト":"body weight","プレス":"industrial press",
    "絵":"painting","店員":"shop assistant","坊ちゃん":"young boy","エイト":"rowing eight",
    "駕":"horse-drawn carriage","漁":"catch of fish","刃":"blade","ピック":"ice axe pick",
    "馬車":"horse-drawn carriage","餌":"animal feed","アッパー":"shoe upper","用心棒":"door bar",
    "バンド":"strap","おなら":"flatulence","ランチ":"motor launch","林":"grove","燐寸":"matchstick",
    "張り紙":"posted notice","コラム":"text column","ライブハウス":"live music venue","クランク":"crank bend",
    "板":"board","雲行き":"sky conditions","乗馬":"riding horse","オルガン":"pipe organ",
    "教壇":"teacher’s platform","リング":"boxing ring","版":"printing plate","チップ":"pen tip",
    "奥地":"remote interior","アンサンブル":"outfit","光線":"beam of light","ペンション":"guesthouse",
    "機雷":"sea mine","メリー":"crib mobile","雑音":"static","サーバー":"cake server",
    "ブーム":"sailboat boom","トレーナー":"fitness trainer","アウトレット":"outlet store",
    "受付":"reception desk","サスペンション":"vehicle suspension","胴":"torso","コンパクト":"powder compact",
    "鍋":"cooking pot","汚れ":"stain","料理":"dish","グローブ":"baseball glove","間取り":"floor plan",
    "ジャー":"insulated jar","金屏風":"gold folding screen","音頭":"ensemble leader","葷":"pungent vegetable",
    "龕":"miniature shrine","鱈":"cod","かまくら":"snow hut","日の丸":"red sun disc","呼び出し":"sumo usher",
    "碑":"inscribed stone","眼鏡":"glasses","鞄":"bag","コップ":"drinking glass","皿":"plate",
    "戦車":"military tank","アイロン":"clothes iron","切手":"postage stamp","床":"bed","手紙":"letter",
}
def clean(text):
    return re.sub(r"\s*\(.*", "", re.sub(r"^\([^)]*\)\s*", "", text)).split(",")[0].strip()

def project():
    target = Path("public/kg.json")
    kg = json.loads(target.read_text())
    with open("scripts/concepts-en.tsv", encoding="utf-8", newline="") as f:
        rows = list(csv.DictReader(f, delimiter="\t"))
    by_id = {v["uid"]:v for v in rows}
    assert len(by_id) == len(rows) == 4789
    for r in kg:
        v = by_id.pop(r["uid"], None)
        if v:
            assert (v["japanese"],v["reading"],v["kind"],v["descriptions"]) == (
                r["name"],r["reading"],r["kind"]," | ".join(r["descriptions"])),r["uid"]
        original = v["english"] if v else r["meaning"]
        label = corrections.get(r["name"]) or clean(original) or clean(r["meaning"])
        label = " ".join(label.split())
        assert label and len(label)<=36 and not re.search(r"[一-鿿()]|  ",label), (r["name"],label)
        r.pop("englishRank",None)
        r["english"]=label
        if v and v["freq_rank"] and label==v["english"]:
            r["englishRank"]=int(v["freq_rank"])
    assert not by_id
    print(len(rows),"English source rows,",len(kg),"senses,",len(set(r["english"] for r in kg)),"distinct labels")
    target.write_text(json.dumps(kg,ensure_ascii=False,separators=(",",":")))

if __name__=="__main__":
    project()
