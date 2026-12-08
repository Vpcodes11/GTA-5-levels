import {NodeIO} from '@gltf-transform/core';import {ALL_EXTENSIONS} from '@gltf-transform/extensions';import sharp from 'sharp';
const io=new NodeIO().registerExtensions(ALL_EXTENSIONS);const doc=await io.read(process.argv[2]);
for(const m of doc.getRoot().listMaterials()){
  console.log(m.getName(),m.getAlphaMode());
  const hair=m.getAlphaMode()!=='OPAQUE';
  for(const [slot,t] of [['base',m.getBaseColorTexture()],['normal',m.getNormalTexture()]]){if(!t)continue;
    const img=sharp(Buffer.from(t.getImage()));const meta=await img.metadata();const st=await sharp(Buffer.from(t.getImage())).stats();
    console.log(' ',slot,meta.width,meta.channels,'alpha min',meta.channels===4?st.channels[3].min:'-');
    let out;
    if(hair){out=await sharp(Buffer.from(t.getImage())).resize(512,512).png({compressionLevel:9,palette:true,quality:90}).toBuffer();t.setMimeType('image/png')}
    else{out=await sharp(Buffer.from(t.getImage())).removeAlpha().jpeg({quality:slot==='normal'?88:84,mozjpeg:true}).toBuffer();t.setMimeType('image/jpeg')}
    t.setImage(new Uint8Array(out));console.log('   ->',out.length)}
}
await io.write(process.argv[3],doc);
