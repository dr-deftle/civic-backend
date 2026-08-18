~require('dotenv').config(); // Loads your .env file
const express = require('express');
const cors = require('cors');
const mongoose = require('mongoose');
const multer = require('multer');
const { CloudinaryStorage } = require('multer-storage-cloudinary');
const cloudinary = require('cloudinary').v2;

const app = express();
const PORT = process.env.PORT || 3000;

app.use(cors());
app.use(express.json());

// --- 1. Connect to MongoDB ---
mongoose.connect(process.env.MONGODB_URI)
  .then(() => console.log('Successfully connected to MongoDB!'))
  .catch(err => console.error('MongoDB connection error:', err));

// --- 2. Define the Database Structure (Schema) ---
const reportSchema = new mongoose.Schema({
    latitude: Number,
    longitude: Number,
    address: String,
    severity: String,
    photoUrl: String,
    status: { type: String, default: 'Reported' },
    timestamp: { type: Date, default: Date.now }
});
const Report = mongoose.model('Report', reportSchema);

// --- 3. Configure Cloudinary for Images ---
cloudinary.config({
  cloud_name: process.env.CLOUDINARY_CLOUD_NAME,
  api_key: process.env.CLOUDINARY_API_KEY,
  api_secret: process.env.CLOUDINARY_API_SECRET
});

const storage = new CloudinaryStorage({
  cloudinary: cloudinary,
  params: {
    folder: 'civic-issues', // Creates a folder in your Cloudinary account
    allowed_formats: ['jpg', 'jpeg', 'png']
  },
});
const upload = multer({ storage: storage });

// --- 4. Handle Incoming Reports ---
app.post('/api/report', upload.single('photo'), async (req, res) => {
    try {
        const { lat, lng, severity } = req.body;
        // Get the secure Cloudinary URL instead of a local file path
        const photoUrl = req.file ? req.file.path : null;

        // Convert coordinates to street address
        let streetAddress = "Unknown Street";
        try {
            const geoResponse = await fetch(`https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}`);
            const geoData = await geoResponse.json();
            if (geoData && geoData.display_name) {
                streetAddress = geoData.display_name;
            }
        } catch (geoErr) {
            console.log("Geocoding failed, keeping unknown street.");
        }

        // Save to Database
        const newReport = new Report({
            latitude: lat,
            longitude: lng,
            address: streetAddress,
            severity: severity,
            photoUrl: photoUrl
        });

        await newReport.save();
        console.log("New Report Saved to Database:", newReport);

        res.status(200).json({ message: "Report successfully saved", report: newReport });
    } catch (error) {
        console.error(error);
        res.status(500).json({ error: "Internal Server Error" });
    }
});

// --- 5. Fetch all reports (For your dashboard later) ---
app.get('/api/reports', async (req, res) => {
    try {
        // Find all reports and sort by newest first
        const reports = await Report.find().sort({ timestamp: -1 });
        res.json(reports);
    } catch (error) {
        res.status(500).json({ error: "Failed to fetch reports" });
    }
});

app.listen(PORT, () => {
    console.log(`Server running on port ${PORT}`);
});