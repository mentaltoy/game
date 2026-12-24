// Export the three original ImageGen paintings at native resolution.
const sharp = require('sharp');
const path = require('node:path');
for (const name of ['valley','canopy','fronds']) {
  sharp(path.join(__dirname,name+'.png')).webp({quality:91, alphaQuality:100, effort:5})
    .toFile(path.join(__dirname,'../../dist/assets/'+name+'-v20.webp')).catch(error=>{
      console.error(error);
      process.exitCode=1;
    });
}
