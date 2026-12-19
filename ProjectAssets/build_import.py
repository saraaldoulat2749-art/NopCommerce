import csv, os, zipfile, xml.sax.saxutils as xu
from pathlib import Path
root=Path.cwd(); assets=root/'ProjectAssets'
cat_files=[('GemstoneDecor','gemstone_decor_catalog_draft.csv'),('GemstoneBeautyTools','gemstone_beauty_tools_catalog_draft.csv'),('GemstoneAccessories','gemstone_accessories_catalog_draft.csv')]
products=[]
def readcat(folder,csvname,category):
    with open(assets/csvname,encoding='utf-8-sig',newline='') as f:
        for row in csv.DictReader(f):
            products.append(dict(en=row['English name'],ar=row['Arabic name'],price=row['Suggested price JOD'],ardesc=row['Arabic description'],image=str((assets/folder/row['Image file']).resolve()),cat=category))
readcat('GemstoneDecor','gemstone_decor_catalog_draft.csv','Gemstone Decor')
readcat('GemstoneBeautyTools','gemstone_beauty_tools_catalog_draft.csv','Gemstone Beauty Tools')
readcat('GemstoneAccessories','gemstone_accessories_catalog_draft.csv','Gemstone Accessories')
names=['Amethyst Necklace','Rose Quartz Bracelet','Moonstone Ring','Lapis Lazuli Earrings','Citrine Necklace',"Tiger's Eye Bracelet",'Emerald Ring','Ruby Earrings','Sapphire Necklace','Black Onyx Bracelet','Garnet Ring','Aquamarine Earrings','Opal Necklace','Turquoise Bracelet','Peridot Ring']
ar=['قلادة الجمشت','سوار الكوارتز الوردي','خاتم حجر القمر','أقراط اللازورد','قلادة السترين','سوار عين النمر','خاتم الزمرد','أقراط الياقوت الأحمر','قلادة الياقوت الأزرق','سوار العقيق الأسود','خاتم الغارنيت','أقراط الأكوامارين','قلادة الأوبال','سوار الفيروز','خاتم الزبرجد']
prices=[48,35,62,42,45,38,180,155,165,32,58,52,72,30,40]
desc=['قلادة أنيقة تتوسطها قطعة جمشت بنفسجية مصقولة مع سلسلة معدنية.','سوار خرز من الكوارتز الوردي بتدرجات لونية طبيعية وقفل معدني.','خاتم بحجر قمر مصقول يبرز بريقه الهادئ ضمن إطار أنيق.','أقراط بحجر لازورد أزرق عميق مع تفاصيل معدنية أنيقة.','قلادة سترين بلون ذهبي دافئ وتصميم بسيط للاستخدام اليومي.','سوار عين النمر بدرجات بنية وذهبية مع خرز مصقول.','خاتم زمرد أخضر بتصميم راقٍ، وتُرفق تفاصيل التوثيق حسب القطعة.','أقراط ياقوت أحمر بتصميم أنيق وتفاصيل معدنية.','قلادة ياقوت أزرق بلون غني ولمسة كلاسيكية.','سوار عقيق أسود مصقول بتصميم عملي يسهل تنسيقه.','خاتم غارنيت بلون أحمر داكن بتصميم أنيق.','أقراط أكوامارين بألوان زرقاء فاتحة ولمسة ناعمة.','قلادة أوبال بتدرجات لونية مميزة ضمن إطار أنيق.','سوار فيروز بلون أزرق طبيعي وتصميم مناسب لكل يوم.','خاتم زبرجد بلون أخضر فاتح مع تصميم بسيط وأنيق.']
for i,(n,a,p,d) in enumerate(zip(names,ar,prices,desc),1):
    img=next((assets/'GemstoneJewelry').glob(f'{i:02d}_*.png'))
    products.append(dict(en=n,ar=a,price=str(p),ardesc=d,image=str(img.resolve()),cat='Gemstone Jewelry'))
# product order by category list currently decor, beauty, accessories, jewelry
headers=['ProductId','ProductType','Name','ShortDescription','FullDescription','Published','SKU','Price','Categories','Picture1']
loc_headers=['ProductId','Name','ShortDescription','FullDescription']
def xlcol(n):
    out=''
    while n:
        n,rem=divmod(n-1,26);out=chr(65+rem)+out
    return out
def sheet_xml(rows):
    parts=['<?xml version="1.0" encoding="UTF-8" standalone="yes"?><worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData>']
    for ri,row in enumerate(rows,1):
        parts.append(f'<row r="{ri}">')
        for ci,v in enumerate(row,1):
            if v is None: v=''
            ref=f'{xlcol(ci)}{ri}'; val=xu.escape(str(v))
            parts.append(f'<c r="{ref}" t="inlineStr"><is><t xml:space="preserve">{val}</t></is></c>')
        parts.append('</row>')
    parts.append('</sheetData></worksheet>')
    return ''.join(parts)
main=[headers]
for i,p in enumerate(products,1):
    en_desc=f"{p['en']} crafted for an elegant look. Review the item details and gemstone documentation supplied with the specific piece."
    main.append([0,5,p['en'],en_desc,en_desc,'true',f'GEM-{i:03d}',p['price'],p['cat'],p['image']])
arrows=[loc_headers]; enrows=[loc_headers]
for i,p in enumerate(products,1):
    arrows.append([0,p['ar'],p['ardesc'],p['ardesc']])
    en_desc=f"{p['en']} crafted for an elegant look. Review the item details and gemstone documentation supplied with the specific piece."
    enrows.append([0,p['en'],en_desc,en_desc])
workbook='''<?xml version="1.0" encoding="UTF-8" standalone="yes"?><workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="Product" sheetId="1" r:id="rId1"/><sheet name="en" sheetId="2" r:id="rId2"/><sheet name="ar" sheetId="3" r:id="rId3"/></sheets></workbook>'''
rels='''<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/><Relationship Id="rId3" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet3.xml"/></Relationships>'''
ct='''<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet3.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>'''
rootrels='''<?xml version="1.0" encoding="UTF-8" standalone="yes"?><Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>'''
out=assets/'gemstone_products_import.xlsx'
with zipfile.ZipFile(out,'w',zipfile.ZIP_DEFLATED) as z:
    z.writestr('[Content_Types].xml',ct);z.writestr('_rels/.rels',rootrels);z.writestr('xl/workbook.xml',workbook);z.writestr('xl/_rels/workbook.xml.rels',rels)
    z.writestr('xl/worksheets/sheet1.xml',sheet_xml(main));z.writestr('xl/worksheets/sheet2.xml',sheet_xml(enrows));z.writestr('xl/worksheets/sheet3.xml',sheet_xml(arrows))
print(f'Created {out} with {len(products)} products')
