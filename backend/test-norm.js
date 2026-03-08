const x = 'ನಮಸ್ಕಾರ';
const tests = ['ಉದ್ಯೋಗ ಹುಡುಕಿ', 'ಅರ್ಜಿ ಸ್ಥಿತಿ'];

console.log('Original x:', x);
const norm = x.normalize('NFKD').replace(/[^\p{L}\p{N}\s-]/gu, ' ');
console.log('Normalized NFKD:', norm);
console.log('Test regex:', /ನಮಸ್ಕಾರ/.test(norm));

for (const t of tests) {
    const n = t.normalize('NFKD').replace(/[^\p{L}\p{N}\s-]/gu, ' ');
    console.log('Norm:', n);
    console.log('Match jobs:', /ಉದ್ಯೋಗ|ಕೆಲಸ/.test(n));
    console.log('Match status:', /ಸ್ಥಿತಿ|ಅರ್ಜಿ ಸ್ಥಿತಿ/.test(n));
}
