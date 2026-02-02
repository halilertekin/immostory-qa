import * as Minio from 'minio';

const endpoint = 'minio.2run.be';
const accessKey = '67RvX8RCtzObipmPOiMQ';
const secretKey = 'kktN9T2jEnJPtRNqTXRAyiGgEU5PHCF8m7d9cQjs';
const bucket = 'immostory';

const client = new Minio.Client({
    endPoint: endpoint,
    port: 443,
    useSSL: true,
    accessKey,
    secretKey,
});

async function main() {
    const jobId = 'c3e5b5b7-5a52-427b-af97-afe2b547968f';
    const key = `videos/${jobId}/video_${jobId}.mp4`;

    console.log(`Checking for file: ${key} in bucket: ${bucket}`);

    try {
        const stat = await client.statObject(bucket, key);
        console.log('File found!', stat);
    } catch (err: any) {
        if (err.code === 'NotFound') {
            console.log('File NOT found.');
        } else {
            console.error('Error checking file:', err);
        }

        console.log('Listing objects in videos/ folder to debug:');
        const stream = client.listObjects(bucket, `videos/${jobId}/`, true);
        stream.on('data', (obj) => console.log(' - Found:', obj.name, obj.size));
        stream.on('error', (e) => console.error('List error:', e));
    }
}

main();
