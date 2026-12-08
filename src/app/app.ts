import {
  Component,
  signal,
  afterNextRender,
  ElementRef,
  ViewChild,
  AfterViewInit,
  OnDestroy,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { Confirm } from 'notiflix/build/notiflix-confirm-aio';
import { ChangeDetectorRef, inject } from '@angular/core';


interface Piece {
  matrix: number[][];
  x: number;
  y: number;
  color: string;
}

@Component({
  selector: 'app-root',
  imports: [CommonModule],
  templateUrl: './app.html',
  styleUrl: './app.css',
})
export class App implements AfterViewInit, OnDestroy {
  protected readonly title = signal('atividade');

  @ViewChild('boardCanvas') canvasRef?: ElementRef<HTMLCanvasElement>;

  private readonly cols = 10;
  private readonly rows = 20;
  private readonly blockSize = 28;

  private ctx: CanvasRenderingContext2D | null = null;
  private board: string[][] = [];
  private currentPiece!: Piece;
  private dropTimer = 0;
  private dropInterval = 700;
  private lastTime = 0;
  private animationFrameId: number | null = null;
  private isBrowser = false;
  private cdr = inject(ChangeDetectorRef);

  score = 0;
  lines = 0;
  gameOver = false;

  private readonly shapes: { matrix: number[][]; color: string }[] = [
    { matrix: [[1, 1, 1, 1]], color: '#00f0f0' },
    { matrix: [[1, 1], [1, 1]], color: '#f0f000' },
    { matrix: [[0, 1, 0], [1, 1, 1]], color: '#a000f0' },
    { matrix: [[1, 0, 0], [1, 1, 1]], color: '#0000f0' },
    { matrix: [[0, 0, 1], [1, 1, 1]], color: '#f0a000' },
    { matrix: [[0, 1, 1], [1, 1, 0]], color: '#00f000' },
    { matrix: [[1, 1, 0], [0, 1, 1]], color: '#f00000' },
  ];

  constructor() {
    afterNextRender(() => {
      this.isBrowser = true;
      window.addEventListener('keydown', this.handleKeyDown);

      Confirm.init({
        width: '320px',
        borderRadius: '12px',
        backOverlay: true,
        plainText: true,
        titleColor: '#32c682',
        okButtonBackground: '#32c682',
        cancelButtonBackground: '#a9a9a9',
      });
      
      this.initCanvas();

      const saved = localStorage.getItem(this.storageKey);
if (saved) {
  this.bestScore = Number(saved) || 0;
  
}
    });
  }

  ngAfterViewInit(): void {
    if (this.isBrowser) {
      this.initCanvas();
    }
  }

  ngOnDestroy(): void {
    if (this.isBrowser) {
      window.removeEventListener('keydown', this.handleKeyDown);
    }
    if (this.animationFrameId !== null) {
      cancelAnimationFrame(this.animationFrameId);
    }
  }

  private initCanvas(): void {
    if (!this.canvasRef || this.ctx) return;

    const canvas = this.canvasRef.nativeElement;
    canvas.width = this.cols * this.blockSize;
    canvas.height = this.rows * this.blockSize;
    this.ctx = canvas.getContext('2d');

    this.restartGame();
    this.lastTime = performance.now();
    this.loop(this.lastTime);
  }

  abrirConfirmacao(): void {
    Confirm.merge({
      plainText: false,
    });

    Confirm.show(
      'Confirmar ação',
      'Deseja continuar com <b>esta operação</b>?',
      'Confirmar',
      'Cancelar',
      () => {
        console.log('Confirmado');
      },
      () => {
        console.log('Cancelado');
      }
    );
  }

  restartGame(): void {
    this.board = Array.from({ length: this.rows }, () =>
      Array.from({ length: this.cols }, () => '')
    );
    this.score = 0;
    this.lines = 0;
    this.dropInterval = 700;
    this.gameOver = false;
    this.spawnPiece();
    this.draw();
  }

  private spawnPiece(): void {
    const template = this.shapes[Math.floor(Math.random() * this.shapes.length)];
    const matrix = template.matrix.map((row) => [...row]);
    this.currentPiece = {
      matrix,
      x: Math.floor(this.cols / 2) - Math.floor(matrix[0].length / 2),
      y: 0,
      color: template.color,
    };

    if (this.collides(this.currentPiece, 0, 0)) {
      this.gameOver = true;
    }
  }

  private collides(
    piece: Piece,
    offsetX: number,
    offsetY: number,
    matrix = piece.matrix
  ): boolean {
    for (let y = 0; y < matrix.length; y++) {
      for (let x = 0; x < matrix[y].length; x++) {
        if (!matrix[y][x]) continue;

        const nextX = piece.x + x + offsetX;
        const nextY = piece.y + y + offsetY;

        if (nextX < 0 || nextX >= this.cols || nextY >= this.rows) {
          return true;
        }

        if (nextY >= 0 && this.board[nextY][nextX]) {
          return true;
        }
      }
    }
    return false;
  }

  private rotateMatrix(matrix: number[][]): number[][] {
    const rows = matrix.length;
    const cols = matrix[0].length;
    const rotated: number[][] = Array.from({ length: cols }, () => Array(rows).fill(0));

    for (let y = 0; y < rows; y++) {
      for (let x = 0; x < cols; x++) {
        rotated[x][rows - 1 - y] = matrix[y][x];
      }
    }
    return rotated;
  }

  private rotatePiece(): void {
    if (this.gameOver) return;
    const rotated = this.rotateMatrix(this.currentPiece.matrix);
    if (!this.collides(this.currentPiece, 0, 0, rotated)) {
      this.currentPiece.matrix = rotated;
    }
  }

  private movePiece(dx: number, dy: number): boolean {
    if (this.gameOver) return false;

    if (!this.collides(this.currentPiece, dx, dy)) {
      this.currentPiece.x += dx;
      this.currentPiece.y += dy;
      return true;
    }

    if (dy > 0) {
      this.lockPiece();
      this.clearLines();
      this.spawnPiece();
    }
    return false;
  }

  private hardDrop(): void {
    if (this.gameOver) return;
    while (!this.collides(this.currentPiece, 0, 1)) {
      this.currentPiece.y += 1;
      this.score += 2;
    }
    this.lockPiece();
    this.clearLines();
    this.spawnPiece();
    this.updateBestScore();
    this.cdr.detectChanges();
  }

  private lockPiece(): void {
    for (let y = 0; y < this.currentPiece.matrix.length; y++) {
      for (let x = 0; x < this.currentPiece.matrix[y].length; x++) {
        if (!this.currentPiece.matrix[y][x]) continue;
        const boardY = this.currentPiece.y + y;
        const boardX = this.currentPiece.x + x;
        if (boardY >= 0 && boardY < this.rows && boardX >= 0 && boardX < this.cols) {
          this.board[boardY][boardX] = this.currentPiece.color;
        }
      }
    }
  }

  private clearLines(): void {
    let cleared = 0;

    for (let y = this.rows - 1; y >= 0; y--) {
      if (this.board[y].every((cell) => cell !== '')) {
        this.board.splice(y, 1);
        this.board.unshift(Array.from({ length: this.cols }, () => ''));
        cleared++;
        y++;
        if (cleared > 0) {
      this.lines += cleared;
      this.score += cleared * 100 * cleared;
      this.dropInterval = Math.max(150, 700 - this.lines * 25);
      this.updateBestScore();
      this.cdr.detectChanges();
    }
      }
      
    }

    if (cleared > 0) {
  this.lines += cleared;
  this.score += cleared * 100 * cleared;
  this.dropInterval = Math.max(150, 700 - this.lines * 25);
  this.cdr.detectChanges();
}
  }

  private handleKeyDown = (event: KeyboardEvent): void => {
    if (this.gameOver) return;

    if (['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', ' '].includes(event.key)) {
      event.preventDefault();
    }

    switch (event.key) {
      case 'ArrowLeft':
        this.movePiece(-1, 0);
        break;
      case 'ArrowRight':
        this.movePiece(1, 0);
        break;
      case 'ArrowDown':
        this.movePiece(0, 1);
        break;
      case 'ArrowUp':
        this.rotatePiece();
        break;
      case ' ':
        this.hardDrop();
        break;
    }

    this.draw();
  };

  private loop = (now: number): void => {
    const delta = now - this.lastTime;
    this.lastTime = now;

    if (!this.gameOver) {
      this.dropTimer += delta;
      if (this.dropTimer >= this.dropInterval) {
        this.dropTimer = 0;
        this.movePiece(0, 1);
      }
    }

    this.draw();
    this.animationFrameId = requestAnimationFrame(this.loop);
  };

  private draw(): void {
    if (!this.ctx) return;

    this.ctx.fillStyle = '#14141c';
    this.ctx.fillRect(0, 0, this.cols * this.blockSize, this.rows * this.blockSize);

    for (let y = 0; y < this.rows; y++) {
      for (let x = 0; x < this.cols; x++) {
        if (this.board[y][x]) {
          this.drawBlock(x, y, this.board[y][x]);
        }
      }
    }

    if (!this.gameOver && this.currentPiece) {
      for (let y = 0; y < this.currentPiece.matrix.length; y++) {
        for (let x = 0; x < this.currentPiece.matrix[y].length; x++) {
          if (this.currentPiece.matrix[y][x]) {
            this.drawBlock(
              this.currentPiece.x + x,
              this.currentPiece.y + y,
              this.currentPiece.color
            );
          }
        }
      }
    }
  }

  private drawBlock(x: number, y: number, color: string): void {
    if (!this.ctx || y < 0) return;

    const px = x * this.blockSize;
    const py = y * this.blockSize;

    this.ctx.fillStyle = color;
    this.ctx.fillRect(px + 1, py + 1, this.blockSize - 2, this.blockSize - 2);
  }
  private readonly storageKey = 'tetris_best_score';
bestScore = 0;

private updateBestScore(): void {
  if (!this.isBrowser) return;

  if (this.score > this.bestScore) {
    this.bestScore = this.score;
    localStorage.setItem(this.storageKey, String(this.bestScore));
  }
}
}