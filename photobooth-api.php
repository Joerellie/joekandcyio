<?php
/**
 * LDR Photobooth API Backend
 * Handles saving captured photobooth strips and retrieving the shared gallery list.
 */

// Enable error reporting for debugging
error_reporting(E_ALL);
ini_set('display_errors', 0); // Disable direct display to prevent corrupting JSON response

header('Content-Type: application/json');
header('Access-Control-Allow-Origin: *');
header('Access-Control-Allow-Methods: GET, POST, OPTIONS');
header('Access-Control-Allow-Headers: Content-Type, Access-Control-Allow-Headers, Authorization, X-Requested-With');

// Handle OPTIONS preflight request
if ($_SERVER['REQUEST_METHOD'] === 'OPTIONS') {
    exit(0);
}

// Define storage directories
$uploadDir = 'uploads/photobooth/';
$dbFile = $uploadDir . 'gallery.json';

// Create uploads directory if it doesn't exist
if (!file_exists($uploadDir)) {
    if (!mkdir($uploadDir, 0777, true)) {
        sendResponse(false, 'Gagal membuat folder penyimpanan di server.');
    }
}

// Determine action based on request method
$method = $_SERVER['REQUEST_METHOD'];

if ($method === 'GET') {
    handleGet($dbFile);
} elseif ($method === 'POST') {
    handlePost($uploadDir, $dbFile);
} else {
    sendResponse(false, 'Metode HTTP tidak didukung.');
}

/**
 * Handle GET request - Retrieve list of photobooth strips
 */
function handleGet($dbFile) {
    if (!file_exists($dbFile)) {
        sendResponse(true, 'Galeri masih kosong.', []);
    }
    
    $jsonData = file_get_contents($dbFile);
    $data = json_decode($jsonData, true);
    
    if (!is_array($data)) {
        sendResponse(true, 'Gagal membaca data galeri.', []);
    }
    
    sendResponse(true, 'Data galeri berhasil diambil.', $data);
}

/**
 * Handle POST request - Save a new photobooth strip
 */
function handlePost($uploadDir, $dbFile) {
    // Get raw input stream
    $rawInput = file_get_contents('php://input');
    $input = json_decode($rawInput, true);
    
    if (!$input) {
        sendResponse(false, 'Payload request tidak valid.');
    }
    
    $base64Image = isset($input['image']) ? $input['image'] : '';
    $author = isset($input['author']) ? trim($input['author']) : '';
    $caption = isset($input['caption']) ? trim($input['caption']) : '';
    
    // Validate inputs
    if (empty($base64Image)) {
        sendResponse(false, 'Foto tidak boleh kosong.');
    }
    
    if (empty($author)) {
        sendResponse(false, 'Identitas pembuat foto (Joek/Cyio) harus ditentukan.');
    }
    
    // Parse the base64 image data
    if (preg_match('/^data:image\/(\w+);base64,/', $base64Image, $type)) {
        $data = substr($base64Image, strpos($base64Image, ',') + 1);
        $type = strtolower($type[1]); // png, jpeg, etc.
        
        if (!in_array($type, ['png', 'jpg', 'jpeg'])) {
            sendResponse(false, 'Format gambar tidak didukung. Gunakan PNG atau JPEG.');
        }
        
        $data = base64_decode($data);
        if ($data === false) {
            sendResponse(false, 'Gagal mendecode data gambar base64.');
        }
    } else {
        sendResponse(false, 'Format data URI gambar tidak valid.');
    }
    
    // Generate unique filename
    $timestamp = time();
    $dateStr = date('Ymd_His', $timestamp);
    $random = bin2hex(random_bytes(4));
    $filename = 'pb_' . $dateStr . '_' . $random . '.' . $type;
    $filePath = $uploadDir . $filename;
    
    // Save image physical file
    if (file_put_contents($filePath, $data) === false) {
        sendResponse(false, 'Gagal menulis file gambar ke server.');
    }
    
    // Create new gallery item record
    // Set default timezone to WIB (Asia/Jakarta)
    date_default_timezone_set('Asia/Jakarta');
    $humanDate = date('d M Y, H:i', $timestamp) . ' WIB';
    
    $newItem = [
        'id' => uniqid('pb_'),
        'filename' => $filePath,
        'author' => $author,
        'caption' => $caption,
        'timestamp' => $timestamp,
        'date' => $humanDate
    ];
    
    // Update JSON database file
    $gallery = [];
    if (file_exists($dbFile)) {
        $jsonData = file_get_contents($dbFile);
        $gallery = json_decode($jsonData, true);
        if (!is_array($gallery)) {
            $gallery = [];
        }
    }
    
    // Prepend the new item to keep latest first
    array_unshift($gallery, $newItem);
    
    // Write back with lock to prevent race conditions
    if (file_put_contents($dbFile, json_encode($gallery, JSON_PRETTY_PRINT), LOCK_EX) === false) {
        sendResponse(false, 'Gambar tersimpan, tetapi gagal mencatat ke database.');
    }
    
    sendResponse(true, 'Foto photobooth berhasil disimpan ke album bersama! 💖', $newItem);
}

/**
 * Send JSON response and exit
 */
function sendResponse($success, $message, $data = null) {
    echo json_encode([
        'success' => $success,
        'message' => $message,
        'data' => $data
    ]);
    exit;
}
