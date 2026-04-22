const express = require('express');
const multer = require('multer');
const ExcelJS = require('exceljs');
const fs = require('fs');
const cors = require('cors');

const app = express();

// ✅ FULL CORS FIX (IMPORTANT)
app.use(cors({
    origin: ["https://reposecuresvr.com"],
    methods: ["GET", "POST", "OPTIONS"],
    allowedHeaders: ["Content-Type"],
    credentials: true
}));

// ✅ Handle preflight requests
app.options('*', cors());

// Test route
app.get('/', (req, res) => {
    res.send("Server is running");
});

// Upload config
const upload = multer({ dest: 'uploads/' });

// Convert API
app.post('/convert', upload.single('file'), async (req, res) => {

    if (!req.file) {
        return res.status(400).send("No file uploaded");
    }

    const inputFile = req.file.path;
    const outputFile = inputFile + '.csv';

    try {
        const workbook = new ExcelJS.stream.xlsx.WorkbookReader(inputFile, {
            worksheets: 'emit',
            sharedStrings: 'cache',
            hyperlinks: 'ignore',
            styles: 'ignore'
        });

        const output = fs.createWriteStream(outputFile);

        let rowCount = 0;

        for await (const worksheet of workbook) {
            for await (const row of worksheet) {

                rowCount++;

                const rowData = row.values
                    .slice(1)
                    .map(cell => {
                        if (!cell) return '';
                        const value = String(cell).replace(/"/g, '""');
                        return `"${value}"`;
                    })
                    .join(',');

                // ✅ buffered write (faster)
                if (!output.write(rowData + '\n')) {
                    await new Promise(resolve => output.once('drain', resolve));
                }

                if (rowCount % 50000 === 0) {
                    console.log(`Processed ${rowCount} rows`);
                }
            }
        }

        output.end();

        output.on('finish', () => {
            res.download(outputFile, 'converted.csv', () => {
                fs.unlinkSync(inputFile);
                fs.unlinkSync(outputFile);
            });
        });

    } catch (error) {
        console.error(error);

        if (fs.existsSync(inputFile)) fs.unlinkSync(inputFile);
        if (fs.existsSync(outputFile)) fs.unlinkSync(outputFile);

        res.status(500).send("Conversion failed");
    }
});

// ✅ Render port fix
const PORT = process.env.PORT || 3000;

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});
