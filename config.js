// Link mô hình 
const MODEL_URL = "https://teachablemachine.withgoogle.com/models/IrIHpydS7/";

// Tên (key) phải TRÙNG tên lớp trong Teachable Machine
const HEX = {"đỏ":"#e53935","cam":"#fb8c00","vàng":"#fdd835","đen":"#212121","hồng":"#f48fb1","nâu":"#795548","tím":"#8e24aa","xanh lá":"#43a047","chàm":"#3f51b5","be":"#e8d8b9","bạc":"#c0c0c0","trắng":"#ffffff","xám":"#9e9e9e","xanh dương, lam":"#1e88e5"};
// Màu dùng cho Bingo (loại các màu dễ nhầm)
const POOL = ["đỏ","cam","vàng","đen","hồng","nâu","tím","xanh lá","trắng","xanh dương, lam"];
const LINES = [[0,1,2],[3,4,5],[6,7,8],[0,3,6],[1,4,7],[2,5,8],[0,4,8],[2,4,6]];
const GAME_SEC = 60, HOLD_MS = 900, MIN_P = 0.8;