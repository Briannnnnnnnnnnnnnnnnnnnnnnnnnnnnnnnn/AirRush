import { useEffect, useRef, useState, useCallback } from "react";
import { Button } from "@/components/ui/button";
import { Trophy, Target, Coins, ShoppingBag, ChevronLeft } from "lucide-react";

// Types
interface Position {
	x: number;
	y: number;
}

interface Velocity {
	x: number;
	y: number;
}

interface Circle {
	id: number;
	x: number;
	y: number;
	radius: number;
	velocityX?: number;
	lifetime?: number;
	disappearTime?: number;
	spawnTime: number;
	scale: number;
	opacity: number;
}

interface SuperBoost {
	id: number;
	x: number;
	y: number;
	radius: number;
	spawnTime: number;
	scale: number;
	opacity: number;
	rotation: number;
}

interface Enemy {
	id: number;
	x: number;
	y: number;
	size: number;
	velocityX: number;
	velocityY: number;
	spawnTime: number;
	scale: number;
	opacity: number;
	rotation: number;
}

interface Particle {
	id: number;
	x: number;
	y: number;
	velocityX: number;
	velocityY: number;
	life: number;
	color: string;
	size: number;
}

interface ShockWave {
	id: number;
	x: number;
	y: number;
	radius: number;
	maxRadius: number;
	life: number;
}

interface CoinParticle {
	id: number;
	x: number;
	y: number;
	velocityX: number;
	velocityY: number;
	life: number;
	value: number;
}

interface Skin {
	id: string;
	name: string;
	color: string;
	glowColor: string;
	price: number;
	locked: boolean;
}

type GameState = "menu" | "playing" | "dead" | "shop";

// Constants - Adjusted for 9:16 portrait and improved gameplay
const PLAYER_SIZE = 24; // Reduced from 28
const CIRCLE_RADIUS = 16; // Reduced from 20
const ENEMY_SIZE = 20; // Enemy diamond size
const SUPER_BOOST_RADIUS = 24; // Super boost size - larger than normal circles
const INITIAL_GRAVITY = 0.6;
const GRAVITY_INCREASE_RATE = 0.012;
const LAUNCH_POWER = 18;
const UPWARD_IMPULSE_BASE = 16;
const SUPER_BOOST_IMPULSE = 32; // Much stronger impulse for super boost
const MAX_AIM_DISTANCE = 180;
const DEATH_ZONE_HEIGHT = 120;
const MIN_REACHABLE_CIRCLES = 1;
const CANVAS_ASPECT_RATIO = 9 / 16;
const SPAWN_ANIMATION_DURATION = 400;
const CAMERA_SMOOTHNESS = 0.08;
const MIN_CIRCLE_DISTANCE = 120; // Minimum distance between circles
const MIN_SPAWN_HEIGHT_ABOVE_LAVA = 350; // Minimum height above lava for spawning

// Skins available in the shop
const AVAILABLE_SKINS: Skin[] = [
	{ id: "default", name: "Rosa Clássico", color: "#f43f5e", glowColor: "#f43f5e", price: 0, locked: false },
	{ id: "golden", name: "Estrela Dourada", color: "#fbbf24", glowColor: "#f59e0b", price: 100, locked: true },
	{ id: "emerald", name: "Gema Esmeralda", color: "#10b981", glowColor: "#059669", price: 200, locked: true },
	{ id: "sapphire", name: "Gelo Safira", color: "#3b82f6", glowColor: "#2563eb", price: 300, locked: true },
	{ id: "amethyst", name: "Sonho Ametista", color: "#a855f7", glowColor: "#9333ea", price: 400, locked: true },
	{ id: "ruby", name: "Fogo Rubi", color: "#ef4444", glowColor: "#dc2626", price: 500, locked: true },
	{ id: "diamond", name: "Elite Diamante", color: "#e0e7ff", glowColor: "#c7d2fe", price: 1000, locked: true },
	{ id: "rainbow", name: "Lenda Arco-Íris", color: "#ff69b4", glowColor: "#9333ea", price: 2000, locked: true },
];

export function Game() {
	const canvasRef = useRef<HTMLCanvasElement>(null);
	const containerRef = useRef<HTMLDivElement>(null);
	const animationFrameRef = useRef<number | undefined>(undefined);
	const lastTimeRef = useRef<number>(0);

	// Game state
	const [gameState, setGameState] = useState<GameState>("menu");
	const [score, setScore] = useState(0);
	const [highScore, setHighScore] = useState(() => {
		const saved = localStorage.getItem("airRushHighScore");
		return saved ? parseInt(saved) : 0;
	});
	const [coins, setCoins] = useState(() => {
		const saved = localStorage.getItem("airRushCoins");
		return saved ? parseInt(saved) : 0;
	});
	const [totalCoinsEarned, setTotalCoinsEarned] = useState(0);
	const [unlockedSkins, setUnlockedSkins] = useState<string[]>(() => {
		const saved = localStorage.getItem("airRushUnlockedSkins");
		return saved ? JSON.parse(saved) : ["default"];
	});
	const [currentSkin, setCurrentSkin] = useState<string>(() => {
		const saved = localStorage.getItem("airRushCurrentSkin");
		return saved || "default";
	});

	// Player state
	const playerPos = useRef<Position>({ x: 200, y: 100 });
	const playerVel = useRef<Velocity>({ x: 0, y: 0 });
	const isAiming = useRef<boolean>(false);
	const canAim = useRef<boolean>(true);
	const aimStart = useRef<Position>({ x: 0, y: 0 });
	const aimCurrent = useRef<Position>({ x: 0, y: 0 });

	// Game objects
	const circles = useRef<Circle[]>([]);
	const enemies = useRef<Enemy[]>([]);
	const superBoosts = useRef<SuperBoost[]>([]);
	const particles = useRef<Particle[]>([]);
	const shockWaves = useRef<ShockWave[]>([]);
	const coinParticles = useRef<CoinParticle[]>([]);

	// Game mechanics
	const survivalTime = useRef<number>(0);
	const currentGravity = useRef<number>(INITIAL_GRAVITY);
	const consecutiveHits = useRef<number>(0);
	const lastHitTime = useRef<number>(0);
	const cameraOffset = useRef<number>(0);
	const heightStreak = useRef<number>(0);
	const maxHeight = useRef<number>(150);
	const deathAnimationProgress = useRef<number>(0);
	const isDeathAnimating = useRef<boolean>(false);
	const screenShake = useRef<{ x: number; y: number }>({ x: 0, y: 0 });
	const flashIntensity = useRef<number>(0);
	const [touchFeedback, setTouchFeedback] = useState<Position | null>(null);
	const hasLaunched = useRef<boolean>(false); // Track if player has launched yet
	const [tutorialOpacity, setTutorialOpacity] = useState<number>(1); // For fade out animation

	// Canvas dimensions
	const [dimensions, setDimensions] = useState({ width: 400, height: 800 });

	// Check if a circle is reachable from current player position
	const isCircleReachable = useCallback((circle: Circle, playerX: number, playerY: number, playerVelY: number) => {
		const dx = circle.x - playerX;
		const dy = circle.y - playerY;
		const distance = Math.sqrt(dx * dx + dy * dy);

		// Calculate if player can reach this circle with a launch
		// Consider current velocity and potential launch power
		const maxReachDistance = LAUNCH_POWER * 35 + Math.abs(playerVelY) * 12;

		return distance < maxReachDistance && circle.y > playerY - 250;
	}, []);

	// Check if position is too close to existing circles
	const isTooCloseToOtherCircles = useCallback((x: number, y: number) => {
		return circles.current.some(circle => {
			const dx = circle.x - x;
			const dy = circle.y - y;
			const distance = Math.sqrt(dx * dx + dy * dy);
			return distance < MIN_CIRCLE_DISTANCE;
		});
	}, []);

	// Smart spawn system - ensures always reachable circles with improved spacing
	const spawnCircle = useCallback((forceReachable = false) => {
		let x: number;
		let y: number;
		let attempts = 0;
		const maxAttempts = 20;

		// Calculate visible screen area considering camera offset
		const screenTop = cameraOffset.current; // Top of visible screen in world space
		const screenBottom = cameraOffset.current + dimensions.height; // Bottom of visible screen
		const visibleLavaY = dimensions.height - DEATH_ZONE_HEIGHT + cameraOffset.current; // Lava position in world space

		do {
			if (forceReachable && playerPos.current) {
				// Spawn in a reachable position with wider horizontal spread
				const angle = Math.random() * Math.PI * 0.7 - (Math.PI * 0.35); // Wider upward arc
				const distance = 120 + Math.random() * 180; // Increased distance range
				x = playerPos.current.x + Math.cos(angle) * distance;
				y = playerPos.current.y - Math.abs(Math.sin(angle)) * distance - 80;

				// Ensure within bounds
				x = Math.max(CIRCLE_RADIUS * 3, Math.min(dimensions.width - CIRCLE_RADIUS * 3, x));
				// Keep above player but within upper screen area
				y = Math.min(y, playerPos.current.y - 150);
			} else {
				// Random spawn within visible screen area
				x = CIRCLE_RADIUS * 3 + Math.random() * (dimensions.width - CIRCLE_RADIUS * 6);
				// Spawn in upper 60% of visible screen, well above lava
				const safeZoneTop = screenTop + dimensions.height * 0.1; // Top 10% buffer
				const safeZoneBottom = visibleLavaY - MIN_SPAWN_HEIGHT_ABOVE_LAVA; // Well above lava
				y = safeZoneTop + Math.random() * (safeZoneBottom - safeZoneTop) * 0.6; // Upper 60% of safe zone
			}

			attempts++;
			if (attempts >= maxAttempts) break; // Prevent infinite loop
		} while (isTooCloseToOtherCircles(x, y) && attempts < maxAttempts);

		// If we couldn't find a good position after max attempts, skip spawning
		if (attempts >= maxAttempts && isTooCloseToOtherCircles(x, y)) {
			return;
		}

		const canMove = survivalTime.current > 20 && Math.random() > 0.7;
		const canDisappear = survivalTime.current > 40 && Math.random() > 0.8;
		const now = Date.now();

		circles.current.push({
			id: now + Math.random(),
			x,
			y,
			radius: CIRCLE_RADIUS,
			velocityX: canMove ? (Math.random() - 0.5) * 1.5 : 0,
			lifetime: canDisappear ? 3000 + Math.random() * 2000 : undefined,
			disappearTime: canDisappear ? now + 3000 + Math.random() * 2000 : undefined,
			spawnTime: now,
			scale: 0,
			opacity: 0,
		});
	}, [dimensions.width, dimensions.height, isTooCloseToOtherCircles]);

	// Check if position is too close to circles or other enemies
	const isTooCloseToObjects = useCallback((x: number, y: number) => {
		// SAFETY ZONE: Check distance to player (prevent spawning right on top of player)
		const PLAYER_SAFETY_ZONE = 100; // Reasonable safety zone (reduced from 200)
		const dxPlayer = playerPos.current.x - x;
		const dyPlayer = playerPos.current.y - y;
		const distanceToPlayer = Math.sqrt(dxPlayer * dxPlayer + dyPlayer * dyPlayer);

		// If enemy would spawn too close to player, reject it
		if (distanceToPlayer < PLAYER_SAFETY_ZONE) {
			return true;
		}

		// TRAJECTORY PREDICTION: Check if enemy is in player's velocity path
		// Only check if player is moving FAST
		const playerSpeed = Math.sqrt(playerVel.current.x ** 2 + playerVel.current.y ** 2);
		if (playerSpeed > 5) { // Only predict when moving fast (was 2)
			// Predict player position in next few frames
			const predictSteps = 15; // Predict ~0.25 seconds ahead (reduced from 30)
			for (let t = 1; t <= predictSteps; t++) {
				const predictX = playerPos.current.x + playerVel.current.x * t;
				const predictY = playerPos.current.y + playerVel.current.y * t;
				const dxPredict = predictX - x;
				const dyPredict = predictY - y;
				const predictDistance = Math.sqrt(dxPredict * dxPredict + dyPredict * dyPredict);

				// If player will pass near this position, reject spawn
				if (predictDistance < 80) { // Smaller prediction zone (was 150)
					return true;
				}
			}
		}

		// Check distance to circles
		const tooCloseToCircles = circles.current.some(circle => {
			const dx = circle.x - x;
			const dy = circle.y - y;
			const distance = Math.sqrt(dx * dx + dy * dy);
			return distance < MIN_CIRCLE_DISTANCE; // Use same distance as circle spacing
		});

		// Check distance to other enemies
		const tooCloseToEnemies = enemies.current.some(enemy => {
			const dx = enemy.x - x;
			const dy = enemy.y - y;
			const distance = Math.sqrt(dx * dx + dy * dy);
			return distance < MIN_CIRCLE_DISTANCE; // Keep enemies spaced apart too
		});

		return tooCloseToCircles || tooCloseToEnemies;
	}, []);

	// Spawn enemy with collision detection
	const spawnEnemy = useCallback(() => {
		let x: number;
		let y: number;
		let attempts = 0;
		const maxAttempts = 50; // Increased from 20 to allow more spawn attempts

		const screenTop = cameraOffset.current;
		const visibleLavaY = dimensions.height - DEATH_ZONE_HEIGHT + cameraOffset.current;
		const safeZoneTop = screenTop + dimensions.height * 0.15;
		const safeZoneBottom = visibleLavaY - MIN_SPAWN_HEIGHT_ABOVE_LAVA;

		// Try to find a position that doesn't overlap with circles or enemies
		do {
			x = ENEMY_SIZE * 2 + Math.random() * (dimensions.width - ENEMY_SIZE * 4);
			y = safeZoneTop + Math.random() * (safeZoneBottom - safeZoneTop) * 0.5;
			attempts++;
			if (attempts >= maxAttempts) break; // Prevent infinite loop
		} while (isTooCloseToObjects(x, y) && attempts < maxAttempts);

		// If we couldn't find a good position after max attempts, skip spawning
		if (attempts >= maxAttempts && isTooCloseToObjects(x, y)) {
			return;
		}

		const now = Date.now();
		enemies.current.push({
			id: now + Math.random(),
			x,
			y,
			size: ENEMY_SIZE,
			velocityX: 0, // Stationary - no horizontal movement
			velocityY: 0, // Stationary - no vertical movement
			spawnTime: now,
			scale: 0,
			opacity: 0,
			rotation: 0,
		});
	}, [dimensions.width, dimensions.height, isTooCloseToObjects]);

	// Check if position is too close to any game objects (for super boost spawning)
	const isTooCloseToAnyObject = useCallback((x: number, y: number) => {
		// Check distance to circles
		const tooCloseToCircles = circles.current.some(circle => {
			const dx = circle.x - x;
			const dy = circle.y - y;
			const distance = Math.sqrt(dx * dx + dy * dy);
			return distance < MIN_CIRCLE_DISTANCE;
		});

		// Check distance to enemies
		const tooCloseToEnemies = enemies.current.some(enemy => {
			const dx = enemy.x - x;
			const dy = enemy.y - y;
			const distance = Math.sqrt(dx * dx + dy * dy);
			return distance < MIN_CIRCLE_DISTANCE;
		});

		// Check distance to other super boosts
		const tooCloseToBoosts = superBoosts.current.some(boost => {
			const dx = boost.x - x;
			const dy = boost.y - y;
			const distance = Math.sqrt(dx * dx + dy * dy);
			return distance < MIN_CIRCLE_DISTANCE;
		});

		return tooCloseToCircles || tooCloseToEnemies || tooCloseToBoosts;
	}, []);

	// Spawn super boost with collision detection
	const spawnSuperBoost = useCallback(() => {
		let x: number;
		let y: number;
		let attempts = 0;
		const maxAttempts = 30; // More attempts for super boost to find perfect spot

		const screenTop = cameraOffset.current;
		const visibleLavaY = dimensions.height - DEATH_ZONE_HEIGHT + cameraOffset.current;
		const safeZoneTop = screenTop + dimensions.height * 0.1;
		const safeZoneBottom = visibleLavaY - MIN_SPAWN_HEIGHT_ABOVE_LAVA;

		// Try to find a position that doesn't overlap with ANY objects
		do {
			x = SUPER_BOOST_RADIUS * 3 + Math.random() * (dimensions.width - SUPER_BOOST_RADIUS * 6);
			y = safeZoneTop + Math.random() * (safeZoneBottom - safeZoneTop) * 0.6;
			attempts++;
			if (attempts >= maxAttempts) break;
		} while (isTooCloseToAnyObject(x, y) && attempts < maxAttempts);

		// If we couldn't find a good position, skip spawning
		if (attempts >= maxAttempts && isTooCloseToAnyObject(x, y)) {
			return;
		}

		const now = Date.now();
		superBoosts.current.push({
			id: now + Math.random(),
			x,
			y,
			radius: SUPER_BOOST_RADIUS,
			spawnTime: now,
			scale: 0,
			opacity: 0,
			rotation: 0,
		});
	}, [dimensions.width, dimensions.height, isTooCloseToAnyObject]);

	// Initialize game
	const initGame = useCallback(() => {
		playerPos.current = { x: dimensions.width / 2, y: 150 };
		playerVel.current = { x: 0, y: 0 };
		isAiming.current = false;
		canAim.current = true;
		circles.current = [];
		enemies.current = [];
		superBoosts.current = [];
		particles.current = [];
		coinParticles.current = [];
		survivalTime.current = 0;
		currentGravity.current = INITIAL_GRAVITY;
		consecutiveHits.current = 0;
		lastHitTime.current = 0;
		cameraOffset.current = 0;
		heightStreak.current = 0;
		maxHeight.current = 150;
		deathAnimationProgress.current = 0;
		isDeathAnimating.current = false;
		hasLaunched.current = false; // Reset launch state
		setScore(0);
		setTotalCoinsEarned(0);
		setTutorialOpacity(1); // Reset tutorial opacity

		// Spawn initial circles in reachable positions with proper spacing
		const now = Date.now();
		const minSpacing = MIN_CIRCLE_DISTANCE;
		for (let i = 0; i < 2; i++) { // Reduced from 3 to 2
			const angle = (Math.PI / 4) * i - Math.PI / 6;
			const distance = 140 + i * 60;
			circles.current.push({
				id: now + i,
				x: dimensions.width / 2 + Math.cos(angle) * distance,
				y: 150 - Math.abs(Math.sin(angle)) * distance - i * minSpacing,
				radius: CIRCLE_RADIUS,
				spawnTime: now - SPAWN_ANIMATION_DURATION,
				scale: 1,
				opacity: 1,
			});
		}
	}, [dimensions.width]);

	const createParticles = (x: number, y: number, color: string, count = 12) => {
		for (let i = 0; i < count; i++) {
			const angle = (Math.PI * 2 * i) / count;
			const speed = 2 + Math.random() * 4;
			particles.current.push({
				id: Date.now() + Math.random() + i,
				x,
				y,
				velocityX: Math.cos(angle) * speed,
				velocityY: Math.sin(angle) * speed,
				life: 1,
				color,
				size: 3 + Math.random() * 3,
			});
		}
	};

	const createCoinParticles = (x: number, y: number, coinValue: number) => {
		// Create coin particles that float up
		for (let i = 0; i < 3; i++) {
			coinParticles.current.push({
				id: Date.now() + Math.random() + i,
				x: x + (Math.random() - 0.5) * 30,
				y,
				velocityX: (Math.random() - 0.5) * 2,
				velocityY: -3 - Math.random() * 2,
				life: 1,
				value: coinValue,
			});
		}
	};

	const createExplosion = (x: number, y: number) => {
		// Massive particle explosion - multiple layers
		for (let i = 0; i < 60; i++) {
			const angle = (Math.PI * 2 * i) / 60;
			const speed = 4 + Math.random() * 12;
			const colors = ["#ef4444", "#f97316", "#fbbf24", "#fef08a"];
			particles.current.push({
				id: Date.now() + Math.random() + i,
				x,
				y,
				velocityX: Math.cos(angle) * speed,
				velocityY: Math.sin(angle) * speed - 2, // Upward bias
				life: 1,
				color: colors[Math.floor(Math.random() * colors.length)],
				size: 4 + Math.random() * 6,
			});
		}

		// Add shock wave rings
		for (let i = 0; i < 3; i++) {
			shockWaves.current.push({
				id: Date.now() + Math.random() + i,
				x,
				y,
				radius: 0,
				maxRadius: 150 + i * 50,
				life: 1,
			});
		}

		// Screen shake
		const shakeIntensity = 15;
		screenShake.current = {
			x: (Math.random() - 0.5) * shakeIntensity,
			y: (Math.random() - 0.5) * shakeIntensity,
		};

		// Flash effect
		flashIntensity.current = 1;
	};

	// Game loop
	const gameLoop = useCallback(
		(timestamp: number) => {
			if (gameState !== "playing") return;

			let deltaTime = Math.min(timestamp - lastTimeRef.current, 32);
			lastTimeRef.current = timestamp;

			const canvas = canvasRef.current;
			const ctx = canvas?.getContext("2d");
			if (!canvas || !ctx) return;


			// Death animation handling
			if (isDeathAnimating.current) {
				deathAnimationProgress.current += deltaTime / 1000;

				// Death animation lasts 1.2 seconds
				if (deathAnimationProgress.current >= 1.2) {
					setGameState("dead");
					if (score > highScore) {
						setHighScore(score);
						localStorage.setItem("airRushHighScore", score.toString());
					}
					isDeathAnimating.current = false;
					return;
				}
			}

			// Update survival time and difficulty (only when not aiming and has launched)
			if (!isAiming.current && hasLaunched.current) {
				survivalTime.current += deltaTime / 1000;
			}

			// Gradually increase gravity (progressive difficulty)
			currentGravity.current = INITIAL_GRAVITY + survivalTime.current * GRAVITY_INCREASE_RATE;

			// Update player physics (stop completely when aiming OR hasn't launched yet)
			if (!isDeathAnimating.current && !isAiming.current && hasLaunched.current) {
				playerVel.current.y += currentGravity.current;
				playerPos.current.x += playerVel.current.x;
				playerPos.current.y += playerVel.current.y;

				// Apply air resistance
				playerVel.current.x *= 0.98;
			}

			// Constrain player horizontally
			if (playerPos.current.x < PLAYER_SIZE / 2) {
				playerPos.current.x = PLAYER_SIZE / 2;
				playerVel.current.x = 0;
			} else if (playerPos.current.x > dimensions.width - PLAYER_SIZE / 2) {
				playerPos.current.x = dimensions.width - PLAYER_SIZE / 2;
				playerVel.current.x = 0;
			}

			// Check death (hit ground/lava)
			if (playerPos.current.y > dimensions.height - DEATH_ZONE_HEIGHT - PLAYER_SIZE / 2 && !isDeathAnimating.current) {
				// Start death animation
				isDeathAnimating.current = true;
				deathAnimationProgress.current = 0;

				// Create massive explosion at death location
				const explosionX = playerPos.current.x;
				const explosionY = playerPos.current.y - cameraOffset.current;
				createExplosion(explosionX, explosionY);
			}

			// Update and check collision with enemies
			const now = Date.now();
			enemies.current = enemies.current.filter((enemy) => {
				// Spawn animation
				const spawnProgress = Math.min(1, (now - enemy.spawnTime) / SPAWN_ANIMATION_DURATION);
				enemy.scale = spawnProgress;
				enemy.opacity = spawnProgress;

				// Enemies are stationary - no movement
				// Just update rotation for visual effect
				enemy.rotation += 0.015; // Slow rotation

				// Check collision with player
				const dx = playerPos.current.x - enemy.x;
				const dy = playerPos.current.y - enemy.y;
				const distance = Math.sqrt(dx * dx + dy * dy);

				if (distance < PLAYER_SIZE / 2 + enemy.size * 0.7 && !isDeathAnimating.current) {
					// Player hit enemy - death!
					isDeathAnimating.current = true;
					deathAnimationProgress.current = 0;

					// Create explosion at collision point
					const explosionX = enemy.x;
					const explosionY = enemy.y - cameraOffset.current;
					createExplosion(explosionX, explosionY);

					// Create extra red particles for enemy collision
					for (let i = 0; i < 30; i++) {
						const angle = (Math.PI * 2 * i) / 30;
						const speed = 3 + Math.random() * 6;
						particles.current.push({
							id: Date.now() + Math.random() + i + 1000,
							x: explosionX,
							y: explosionY,
							velocityX: Math.cos(angle) * speed,
							velocityY: Math.sin(angle) * speed,
							life: 1,
							color: "#b91c1c",
							size: 4 + Math.random() * 4,
						});
					}

					return false; // Remove enemy
				}

				// Remove enemies that are off screen or below lava
				const enemyScreenY = enemy.y - cameraOffset.current;
				return enemyScreenY > -100 && enemyScreenY < dimensions.height;
			});

			// Track maximum height for camera
			if (playerPos.current.y < maxHeight.current) {
				maxHeight.current = playerPos.current.y;
				heightStreak.current++;
			}

			// Smooth camera following
			const targetCameraOffset = Math.min(0, maxHeight.current - dimensions.height * 0.3);
			cameraOffset.current += (targetCameraOffset - cameraOffset.current) * CAMERA_SMOOTHNESS;

			// Update circles
			circles.current = circles.current.filter((circle) => {
				// Spawn animation
				const spawnProgress = Math.min(1, (now - circle.spawnTime) / SPAWN_ANIMATION_DURATION);
				circle.scale = spawnProgress;
				circle.opacity = spawnProgress;

				// Move circles
				if (circle.velocityX) {
					circle.x += circle.velocityX;
					if (circle.x < circle.radius || circle.x > dimensions.width - circle.radius) {
						circle.velocityX *= -1;
					}
				}

				// Check if circle should disappear
				if (circle.disappearTime && now > circle.disappearTime) {
					createParticles(circle.x, circle.y - cameraOffset.current, "#64748b", 8);
					return false;
				}

				// Check collision with player
				const dx = playerPos.current.x - circle.x;
				const dy = playerPos.current.y - circle.y;
				const distance = Math.sqrt(dx * dx + dy * dy);

				if (distance < PLAYER_SIZE / 2 + circle.radius * circle.scale) {
					// Hit the circle! Strong upward impulse with parabolic arc
					const impulseStrength = UPWARD_IMPULSE_BASE + survivalTime.current * 0.15;
					playerVel.current.y = -impulseStrength;

					// Add slight horizontal boost for better arc
					playerVel.current.x *= 1.1;

					// Unlock aiming ability
					canAim.current = true;

					// Combo system
					if (timestamp - lastHitTime.current < 2000) {
						consecutiveHits.current++;
					} else {
						consecutiveHits.current = 1;
					}
					lastHitTime.current = timestamp;

					// Enhanced scoring with streak bonus
					const comboMultiplier = Math.min(consecutiveHits.current, 10);
					const comboBonus = comboMultiplier * 8;
					const heightBonus = Math.floor(heightStreak.current / 10);
					const pointsEarned = 10 + comboBonus + heightBonus;
					setScore(prev => prev + pointsEarned);

					// Coin system - earn more coins with higher combos
					const baseCoins = 1;
					const comboCoins = Math.floor(comboMultiplier / 2);
					const coinsEarned = baseCoins + comboCoins;
					setCoins(prev => {
						const newCoins = prev + coinsEarned;
						localStorage.setItem("airRushCoins", newCoins.toString());
						return newCoins;
					});
					setTotalCoinsEarned(prev => prev + coinsEarned);

					// Create enhanced visual effects for combos
					createParticles(circle.x, circle.y - cameraOffset.current, "#22c55e", 20 + comboMultiplier * 3);
					createCoinParticles(circle.x, circle.y - cameraOffset.current, coinsEarned);

					// Extra effects for high combos
					if (consecutiveHits.current >= 5) {
						createParticles(circle.x, circle.y - cameraOffset.current, "#fbbf24", 15);
					}
					if (consecutiveHits.current >= 10) {
						createParticles(circle.x, circle.y - cameraOffset.current, "#a855f7", 20);
					}

					return false;
				}

				// Remove circles that are too far below or above
				const circleScreenY = circle.y - cameraOffset.current;
				return circleScreenY > -200 && circleScreenY < dimensions.height + 100;
			});

			// Update super boosts
			superBoosts.current = superBoosts.current.filter((boost) => {
				// Spawn animation
				const spawnProgress = Math.min(1, (now - boost.spawnTime) / SPAWN_ANIMATION_DURATION);
				boost.scale = spawnProgress;
				boost.opacity = spawnProgress;

				// Rotate for visual effect
				boost.rotation += 0.03;

				// Check collision with player
				const dx = playerPos.current.x - boost.x;
				const dy = playerPos.current.y - boost.y;
				const distance = Math.sqrt(dx * dx + dy * dy);

				if (distance < PLAYER_SIZE / 2 + boost.radius * boost.scale) {
					// Hit super boost! MASSIVE upward impulse
					playerVel.current.y = -SUPER_BOOST_IMPULSE;

					// Add horizontal boost
					playerVel.current.x *= 1.2;

					// Unlock aiming ability
					canAim.current = true;

					// Combo system - super boost counts as hit
					if (timestamp - lastHitTime.current < 2000) {
						consecutiveHits.current += 3; // Bonus combo increase!
					} else {
						consecutiveHits.current = 3; // Start with 3x combo
					}
					lastHitTime.current = timestamp;

					// MASSIVE scoring bonus
					const comboMultiplier = Math.min(consecutiveHits.current, 15);
					const comboBonus = comboMultiplier * 12; // Higher bonus multiplier
					const heightBonus = Math.floor(heightStreak.current / 10);
					const pointsEarned = 50 + comboBonus + heightBonus; // Base 50 points!
					setScore(prev => prev + pointsEarned);

					// LOTS of coins for super boost
					const baseCoins = 5; // 5x more than normal
					const comboCoins = Math.floor(comboMultiplier / 2);
					const coinsEarned = baseCoins + comboCoins;
					setCoins(prev => {
						const newCoins = prev + coinsEarned;
						localStorage.setItem("airRushCoins", newCoins.toString());
						return newCoins;
					});
					setTotalCoinsEarned(prev => prev + coinsEarned);

					// EPIC visual effects - rainbow particles!
					createParticles(boost.x, boost.y - cameraOffset.current, "#a855f7", 30); // Purple
					createParticles(boost.x, boost.y - cameraOffset.current, "#fbbf24", 30); // Gold
					createParticles(boost.x, boost.y - cameraOffset.current, "#22c55e", 30); // Green
					createParticles(boost.x, boost.y - cameraOffset.current, "#06b6d4", 30); // Cyan
					createCoinParticles(boost.x, boost.y - cameraOffset.current, coinsEarned);

					// Extra shock wave for super boost
					shockWaves.current.push({
						id: Date.now() + Math.random(),
						x: boost.x,
						y: boost.y - cameraOffset.current,
						radius: 0,
						maxRadius: 200,
						life: 1,
					});

					return false;
				}

				// Remove boosts that are off screen
				const boostScreenY = boost.y - cameraOffset.current;
				return boostScreenY > -200 && boostScreenY < dimensions.height + 100;
			});

			// Smart spawn management
			const reachableCircles = circles.current.filter(circle =>
				isCircleReachable(circle, playerPos.current.x, playerPos.current.y, playerVel.current.y)
			);

			// Always ensure minimum reachable circles
			if (reachableCircles.length < MIN_REACHABLE_CIRCLES) {
				spawnCircle(true);
			}

			// Progressive difficulty multiplier - used for both circles and enemies
			const difficultyMultiplier = Math.min(survivalTime.current / 30, 3); // Caps at 3x after 90 seconds

			// Regular spawn based on time - progressively increases with difficulty
			const baseMaxCircles = 10;
			const maxCircles = Math.floor(baseMaxCircles + difficultyMultiplier); // Up to 13 circles as game gets harder
			const baseCircleSpawnChance = 0.06;
			const circleSpawnChance = baseCircleSpawnChance + survivalTime.current * 0.001; // Faster increase

			if (circles.current.length < maxCircles && Math.random() < circleSpawnChance) {
				spawnCircle(false);
			}

			// Progressive difficulty - enemies spawn more frequently and in greater numbers
			// Start spawning after 5 seconds, progressively increase both frequency and max count
			const baseMaxEnemies = 3;
			const maxEnemies = Math.floor(baseMaxEnemies + difficultyMultiplier * 2); // Up to 9 enemies max

			if (survivalTime.current > 5 && enemies.current.length < maxEnemies) {
				// Base spawn chance increases over time
				const baseSpawnChance = 0.005;
				const timeMultiplier = survivalTime.current * 0.0003; // Increases faster now
				const difficultyBonus = difficultyMultiplier * 0.002; // Extra spawn chance based on difficulty
				const enemySpawnChance = baseSpawnChance + timeMultiplier + difficultyBonus;

				if (Math.random() < enemySpawnChance) {
					spawnEnemy();
				}
			}

			// Super boost spawning - more frequent and rewarding!
			// Start spawning after 5 seconds (was 10), max 3 on screen at once (was 2)
			const maxSuperBoosts = 3;
			if (survivalTime.current > 5 && superBoosts.current.length < maxSuperBoosts) {
				// Increased spawn rate - roughly every 4-6 seconds (was 8-12)
				const superBoostSpawnChance = 0.02; // Increased from 0.008 (2.5x more frequent)
				if (Math.random() < superBoostSpawnChance) {
					spawnSuperBoost();
				}
			}

			// Update particles
			particles.current = particles.current.filter((particle) => {
				particle.x += particle.velocityX;
				particle.y += particle.velocityY;
				particle.velocityY += 0.2;
				particle.life -= 0.015;
				return particle.life > 0;
			});

			// Update coin particles
			coinParticles.current = coinParticles.current.filter((coin) => {
				coin.x += coin.velocityX;
				coin.y += coin.velocityY;
				coin.velocityY += 0.15; // Slower gravity for coins
				coin.life -= 0.012;
				return coin.life > 0;
			});

			// Update shock waves
			shockWaves.current = shockWaves.current.filter((wave) => {
				wave.radius += (wave.maxRadius / 20); // Expand speed
				wave.life -= 0.05;
				return wave.life > 0;
			});

			// Decay screen shake
			screenShake.current.x *= 0.85;
			screenShake.current.y *= 0.85;

			// Decay flash
			flashIntensity.current *= 0.9;

			// Render
			ctx.clearRect(0, 0, dimensions.width, dimensions.height);

			// Apply screen shake transform
			ctx.save();
			ctx.translate(screenShake.current.x, screenShake.current.y);

			// Background gradient
			const gradient = ctx.createLinearGradient(0, 0, 0, dimensions.height);
			gradient.addColorStop(0, "#0f172a");
			gradient.addColorStop(0.5, "#1e293b");
			gradient.addColorStop(1, "#334155");
			ctx.fillStyle = gradient;
			ctx.fillRect(-50, -50, dimensions.width + 100, dimensions.height + 100); // Oversized to prevent gaps during shake

			// Draw parallax background stars (multiple layers for depth)
			// Layer 1 - Slow moving stars (far)
			ctx.fillStyle = "rgba(255, 255, 255, 0.3)";
			for (let i = 0; i < 40; i++) {
				const x = (i * 167.3) % dimensions.width;
				const y = ((i * 421.7 + cameraOffset.current * 0.1) % dimensions.height);
				const size = 1 + (i % 2) * 0.5;
				ctx.beginPath();
				ctx.arc(x, y, size, 0, Math.PI * 2);
				ctx.fill();
			}

			// Layer 2 - Medium speed stars
			ctx.fillStyle = "rgba(255, 255, 255, 0.5)";
			for (let i = 0; i < 30; i++) {
				const x = ((i * 241.7) % dimensions.width);
				const y = ((i * 337.9 + cameraOffset.current * 0.3) % dimensions.height);
				const size = 1.5 + (i % 2);
				ctx.beginPath();
				ctx.arc(x, y, size, 0, Math.PI * 2);
				ctx.fill();
			}

			// Layer 3 - Fast moving stars (close)
			ctx.fillStyle = "rgba(255, 255, 255, 0.7)";
			for (let i = 0; i < 20; i++) {
				const x = ((i * 311.1) % dimensions.width);
				const y = ((i * 199.3 + cameraOffset.current * 0.6) % dimensions.height);
				const size = 2 + (i % 2);
				ctx.beginPath();
				ctx.arc(x, y, size, 0, Math.PI * 2);
				ctx.fill();
			}

			// Draw circles (targets) with camera offset and spawn animation
			circles.current.forEach((circle) => {
				const screenY = circle.y - cameraOffset.current;

				// Pulsing effect for disappearing circles
				const pulse = circle.disappearTime
					? 0.7 + Math.sin(Date.now() * 0.01) * 0.3
					: 1;

				// Apply spawn animation
				const alpha = circle.opacity * pulse;
				const radius = circle.radius * circle.scale;

				// Vibrant colors
				const color = circle.disappearTime ? "#ef4444" : "#06b6d4";
				ctx.fillStyle = color;
				ctx.shadowColor = color;
				ctx.shadowBlur = 20 * pulse * circle.opacity;
				ctx.globalAlpha = alpha;
				ctx.beginPath();
				ctx.arc(circle.x, screenY, radius, 0, Math.PI * 2);
				ctx.fill();
				ctx.shadowBlur = 0;

				// Inner glow
				const innerGradient = ctx.createRadialGradient(
					circle.x, screenY, 0,
					circle.x, screenY, radius
				);
				innerGradient.addColorStop(0, "rgba(255, 255, 255, 0.6)");
				innerGradient.addColorStop(0.5, "rgba(255, 255, 255, 0.3)");
				innerGradient.addColorStop(1, "rgba(255, 255, 255, 0)");
				ctx.fillStyle = innerGradient;
				ctx.beginPath();
				ctx.arc(circle.x, screenY, radius, 0, Math.PI * 2);
				ctx.fill();
				ctx.globalAlpha = 1;
			});

			// Draw super boosts (epic power-ups with rainbow effect)
			superBoosts.current.forEach((boost) => {
				const screenY = boost.y - cameraOffset.current;

				ctx.save();
				ctx.translate(boost.x, screenY);
				ctx.rotate(boost.rotation);

				// Apply spawn animation
				const scale = boost.scale;
				const alpha = boost.opacity;

				// Pulsing effect - more dramatic than normal circles
				const pulse = 0.85 + Math.sin(Date.now() * 0.005) * 0.15;
				const radius = boost.radius * scale * pulse;

				ctx.globalAlpha = alpha;

				// Rainbow gradient - cycles through colors
				const time = Date.now() * 0.002;
				const gradientAngle = time % (Math.PI * 2);

				// Create rainbow gradient
				const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, radius);

				// Rainbow colors that cycle
				const r1 = Math.floor(127 + Math.sin(time) * 127);
				const g1 = Math.floor(127 + Math.sin(time + Math.PI * 2 / 3) * 127);
				const b1 = Math.floor(127 + Math.sin(time + Math.PI * 4 / 3) * 127);

				const r2 = Math.floor(127 + Math.sin(time + 1) * 127);
				const g2 = Math.floor(127 + Math.sin(time + 1 + Math.PI * 2 / 3) * 127);
				const b2 = Math.floor(127 + Math.sin(time + 1 + Math.PI * 4 / 3) * 127);

				gradient.addColorStop(0, `rgb(${r1}, ${g1}, ${b1})`);
				gradient.addColorStop(0.5, `rgb(${r2}, ${g2}, ${b2})`);
				gradient.addColorStop(1, `rgb(${r1}, ${g1}, ${b1})`);

				// Mega glow effect
				ctx.shadowColor = `rgb(${r1}, ${g1}, ${b1})`;
				ctx.shadowBlur = 40 * alpha;

				// Draw octagon (8-sided shape for super boost)
				ctx.fillStyle = gradient;
				ctx.beginPath();
				for (let i = 0; i < 8; i++) {
					const angle = (Math.PI * 2 * i) / 8;
					const x = Math.cos(angle) * radius;
					const y = Math.sin(angle) * radius;
					if (i === 0) {
						ctx.moveTo(x, y);
					} else {
						ctx.lineTo(x, y);
					}
				}
				ctx.closePath();
				ctx.fill();

				// Draw inner star shape
				ctx.fillStyle = "rgba(255, 255, 255, 0.9)";
				ctx.shadowBlur = 20;
				ctx.shadowColor = "white";
				ctx.beginPath();
				for (let i = 0; i < 8; i++) {
					const angle = (Math.PI * 2 * i) / 8;
					const outerRadius = radius * 0.6;
					const innerRadius = radius * 0.3;

					const isOuter = i % 1 === 0;
					const r = isOuter ? outerRadius : innerRadius;

					const x = Math.cos(angle) * r;
					const y = Math.sin(angle) * r;

					if (i === 0) {
						ctx.moveTo(x, y);
					} else {
						ctx.lineTo(x, y);
					}
				}
				ctx.closePath();
				ctx.fill();

				// Draw central glow
				ctx.shadowBlur = 15;
				ctx.fillStyle = "rgba(255, 255, 255, 1)";
				ctx.beginPath();
				ctx.arc(0, 0, radius * 0.2, 0, Math.PI * 2);
				ctx.fill();

				// Draw rotating sparkles
				for (let i = 0; i < 4; i++) {
					const sparkleAngle = (Math.PI * 2 * i) / 4 + time;
					const sparkleDistance = radius * 0.8;
					const sparkleX = Math.cos(sparkleAngle) * sparkleDistance;
					const sparkleY = Math.sin(sparkleAngle) * sparkleDistance;

					ctx.fillStyle = "rgba(255, 255, 255, 0.8)";
					ctx.beginPath();
					ctx.arc(sparkleX, sparkleY, 2 * alpha, 0, Math.PI * 2);
					ctx.fill();
				}

				ctx.restore();
			});

			// Draw enemies (dangerous 6-pointed stars)
			enemies.current.forEach((enemy) => {
				const screenY = enemy.y - cameraOffset.current;

				ctx.save();
				ctx.translate(enemy.x, screenY);
				ctx.rotate(enemy.rotation);

				// Apply spawn animation
				const scale = enemy.scale;
				const alpha = enemy.opacity;

				// Pulsing danger effect
				const pulse = 0.85 + Math.sin(Date.now() * 0.008) * 0.15;
				const size = enemy.size * scale * pulse;

				// Draw 6-pointed star (hexagram)
				ctx.globalAlpha = alpha;

				// Outer glow - more intense
				ctx.shadowColor = "#dc2626";
				ctx.shadowBlur = 30;

				// Main star body - dark red/orange gradient
				const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, size);
				gradient.addColorStop(0, "#fbbf24"); // Yellow center
				gradient.addColorStop(0.3, "#fb923c"); // Orange
				gradient.addColorStop(0.6, "#dc2626"); // Red
				gradient.addColorStop(1, "#7f1d1d"); // Very dark red edge
				ctx.fillStyle = gradient;

				// Draw 6-pointed star (two overlapping triangles)
				ctx.beginPath();
				for (let i = 0; i < 6; i++) {
					const angle = (Math.PI / 3) * i - Math.PI / 2; // 60 degrees per point, start from top
					const outerRadius = size * 1.3;
					const innerRadius = size * 0.5;

					const isOuterPoint = i % 1 === 0;
					const radius = isOuterPoint ? outerRadius : innerRadius;

					// Outer points
					const outerX = Math.cos(angle) * outerRadius;
					const outerY = Math.sin(angle) * outerRadius;

					if (i === 0) {
						ctx.moveTo(outerX, outerY);
					} else {
						// Draw to inner point first
						const innerAngle = angle - Math.PI / 6;
						const innerX = Math.cos(innerAngle) * innerRadius;
						const innerY = Math.sin(innerAngle) * innerRadius;
						ctx.lineTo(innerX, innerY);
						ctx.lineTo(outerX, outerY);
					}
				}
				// Close back to start
				const firstInnerAngle = -Math.PI / 2 - Math.PI / 6;
				const firstInnerX = Math.cos(firstInnerAngle) * (size * 0.5);
				const firstInnerY = Math.sin(firstInnerAngle) * (size * 0.5);
				ctx.lineTo(firstInnerX, firstInnerY);
				ctx.closePath();
				ctx.fill();

				// Add dark outline for more menacing look
				ctx.strokeStyle = "#7f1d1d";
				ctx.lineWidth = 2;
				ctx.stroke();

				// Inner bright core - smaller and more intense
				ctx.shadowBlur = 15;
				ctx.shadowColor = "#fbbf24";
				ctx.fillStyle = "#fef08a";
				ctx.beginPath();
				ctx.arc(0, 0, size * 0.25, 0, Math.PI * 2);
				ctx.fill();

				// Danger cross pattern
				ctx.shadowBlur = 0;
				ctx.strokeStyle = "#fef08a";
				ctx.lineWidth = 2.5;
				ctx.globalAlpha = alpha * 0.8;
				ctx.beginPath();
				ctx.moveTo(-size * 0.4, 0);
				ctx.lineTo(size * 0.4, 0);
				ctx.stroke();
				ctx.beginPath();
				ctx.moveTo(0, -size * 0.4);
				ctx.lineTo(0, size * 0.4);
				ctx.stroke();

				ctx.restore();
			});

			// Draw shock waves
			shockWaves.current.forEach((wave) => {
				const alpha = wave.life * 0.6;
				ctx.strokeStyle = `rgba(255, 100, 50, ${alpha})`;
				ctx.lineWidth = 8 * wave.life;
				ctx.beginPath();
				ctx.arc(wave.x, wave.y, wave.radius, 0, Math.PI * 2);
				ctx.stroke();

				// Inner glow ring
				ctx.strokeStyle = `rgba(255, 200, 100, ${alpha * 0.8})`;
				ctx.lineWidth = 4 * wave.life;
				ctx.beginPath();
				ctx.arc(wave.x, wave.y, wave.radius * 0.95, 0, Math.PI * 2);
				ctx.stroke();
			});

			// Draw particles
			particles.current.forEach((particle) => {
				ctx.fillStyle = particle.color;
				ctx.globalAlpha = particle.life;
				ctx.shadowColor = particle.color;
				ctx.shadowBlur = 8;
				ctx.beginPath();
				ctx.arc(particle.x, particle.y, particle.size, 0, Math.PI * 2);
				ctx.fill();
				ctx.shadowBlur = 0;
				ctx.globalAlpha = 1;
			});

			// Draw coin particles
			coinParticles.current.forEach((coin) => {
				ctx.save();
				ctx.globalAlpha = coin.life;
				ctx.translate(coin.x, coin.y);

				// Draw coin circle
				ctx.fillStyle = "#fbbf24";
				ctx.shadowColor = "#fbbf24";
				ctx.shadowBlur = 12;
				ctx.beginPath();
				ctx.arc(0, 0, 8, 0, Math.PI * 2);
				ctx.fill();
				ctx.shadowBlur = 0;

				// Draw coin shine
				ctx.fillStyle = "#fef08a";
				ctx.beginPath();
				ctx.arc(-2, -2, 3, 0, Math.PI * 2);
				ctx.fill();

				// Draw coin value
				ctx.fillStyle = "#000";
				ctx.font = "bold 10px Arial";
				ctx.textAlign = "center";
				ctx.textBaseline = "middle";
				ctx.fillText(`+${coin.value}`, 0, 18);

				ctx.restore();
			});

			// Draw death zone (lava)
			const lavaGradient = ctx.createLinearGradient(
				0,
				dimensions.height - DEATH_ZONE_HEIGHT,
				0,
				dimensions.height
			);
			lavaGradient.addColorStop(0, "#7c2d12");
			lavaGradient.addColorStop(0.3, "#dc2626");
			lavaGradient.addColorStop(0.6, "#ef4444");
			lavaGradient.addColorStop(1, "#f97316");
			ctx.fillStyle = lavaGradient;
			ctx.fillRect(0, dimensions.height - DEATH_ZONE_HEIGHT, dimensions.width, DEATH_ZONE_HEIGHT);

			// Animated lava waves
			ctx.strokeStyle = "#fbbf24";
			ctx.lineWidth = 2;
			ctx.globalAlpha = 0.8;
			for (let wave = 0; wave < 3; wave++) {
				ctx.beginPath();
				for (let x = 0; x < dimensions.width; x += 5) {
					const y =
						dimensions.height -
						DEATH_ZONE_HEIGHT +
						Math.sin((x + survivalTime.current * 80 + wave * 50) * 0.03) * 8 +
						wave * 15;
					if (x === 0) ctx.moveTo(x, y);
					else ctx.lineTo(x, y);
				}
				ctx.stroke();
			}
			ctx.globalAlpha = 1;

			// Draw player (smaller square with camera offset and death animation)
			const playerScreenY = playerPos.current.y - cameraOffset.current;
			ctx.save();
			ctx.translate(playerPos.current.x, playerScreenY);

			// Death animation effects
			if (isDeathAnimating.current) {
				const progress = deathAnimationProgress.current;
				const phase1 = Math.min(progress / 0.3, 1); // First 0.3s: squash and sink
				const phase2 = Math.min(Math.max((progress - 0.3) / 0.4, 0), 1); // Next 0.4s: melt
				const phase3 = Math.min(Math.max((progress - 0.7) / 0.5, 0), 1); // Last 0.5s: fade

				// Squash deformation
				const squashY = 1 - phase1 * 0.6; // Squash vertically
				const squashX = 1 + phase1 * 0.4; // Expand horizontally
				ctx.scale(squashX, squashY);

				// Sink into lava
				const sinkOffset = phase1 * 15;
				ctx.translate(0, sinkOffset);

				// Melting effect - rotate and skew
				const meltRotation = phase2 * 0.4;
				ctx.rotate(meltRotation);
				ctx.transform(1, phase2 * 0.3, 0, 1, 0, 0); // Skew

				// Opacity fade
				ctx.globalAlpha = 1 - phase3;

				// Color shift to orange/red (melting)
				const r = Math.floor(244 + (239 - 244) * phase2);
				const g = Math.floor(63 - (68 - 63) * phase2);
				const b = Math.floor(94 - 68 * phase2);
				ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;

				// Increased glow during death
				ctx.shadowColor = "#ef4444";
				ctx.shadowBlur = 25 + phase1 * 15;
			} else {
				// Normal rotation based on velocity
				const rotation = playerVel.current.x * 0.06;
				ctx.rotate(rotation);

				// Get current skin colors
				const skin = AVAILABLE_SKINS.find(s => s.id === currentSkin) || AVAILABLE_SKINS[0];

				// Rainbow skin special effect
				if (currentSkin === "rainbow") {
					const time = Date.now() * 0.003;
					const r = Math.floor(127 + Math.sin(time) * 127);
					const g = Math.floor(127 + Math.sin(time + Math.PI * 2 / 3) * 127);
					const b = Math.floor(127 + Math.sin(time + Math.PI * 4 / 3) * 127);
					ctx.fillStyle = `rgb(${r}, ${g}, ${b})`;
					ctx.shadowColor = `rgb(${r}, ${g}, ${b})`;
				} else {
					ctx.fillStyle = canAim.current ? skin.color : "#fbbf24";
					ctx.shadowColor = canAim.current ? skin.glowColor : "#facc15";
				}

				// Normal glow effect (stronger when can't aim)
				ctx.shadowBlur = canAim.current ? 15 : 20;
			}

			// Main square
			const rectSize = PLAYER_SIZE;
			ctx.beginPath();
			ctx.roundRect(-rectSize / 2, -rectSize / 2, rectSize, rectSize, 7);
			ctx.fill();
			ctx.shadowBlur = 0;

			// Inner highlight (skip during late death animation)
			if (!isDeathAnimating.current || deathAnimationProgress.current < 0.7) {
				ctx.fillStyle = "rgba(255, 255, 255, 0.4)";
				ctx.globalAlpha *= (isDeathAnimating.current ? 0.5 : 1);
				ctx.beginPath();
				ctx.roundRect(-rectSize / 2 + 3, -rectSize / 2 + 3, rectSize - 6, rectSize - 6, 5);
				ctx.fill();
			}

			ctx.restore();

			// Draw aiming indicator (only if allowed to aim)
			if (isAiming.current && canAim.current) {
				const dx = aimStart.current.x - aimCurrent.current.x;
				const dy = aimStart.current.y - aimCurrent.current.y;
				const distance = Math.sqrt(dx * dx + dy * dy);
				const clampedDistance = Math.min(distance, MAX_AIM_DISTANCE);
				const angle = Math.atan2(dy, dx);
				const aimPower = clampedDistance / MAX_AIM_DISTANCE;

				// Draw parabolic trajectory preview
				ctx.strokeStyle = "rgba(255, 255, 255, 0.6)";
				ctx.lineWidth = 3;
				ctx.setLineDash([8, 6]);
				ctx.beginPath();
				ctx.moveTo(playerPos.current.x, playerScreenY);

				// Simulate parabolic arc
				const initialVelX = Math.cos(angle) * LAUNCH_POWER * aimPower;
				const initialVelY = Math.sin(angle) * LAUNCH_POWER * aimPower;

				for (let t = 0; t < 30; t++) {
					const simX = playerPos.current.x + initialVelX * t;
					const simY = playerScreenY + initialVelY * t + (currentGravity.current * t * t) / 2;
					ctx.lineTo(simX, simY);
				}
				ctx.stroke();
				ctx.setLineDash([]);

				// Draw aim line
				ctx.strokeStyle = "#fbbf24";
				ctx.lineWidth = 5;
				ctx.beginPath();
				ctx.moveTo(playerPos.current.x, playerScreenY);
				ctx.lineTo(aimCurrent.current.x, aimCurrent.current.y);
				ctx.stroke();

				// Draw power indicator ring
				ctx.strokeStyle = `rgba(251, 191, 36, ${0.5 + aimPower * 0.5})`;
				ctx.lineWidth = 3 + aimPower * 5;
				ctx.beginPath();
				ctx.arc(playerPos.current.x, playerScreenY, PLAYER_SIZE / 2 + 12 + aimPower * 18, 0, Math.PI * 2);
				ctx.stroke();

				// Draw arrow head
				ctx.fillStyle = "#fbbf24";
				ctx.shadowColor = "#fbbf24";
				ctx.shadowBlur = 10;
				ctx.beginPath();
				const arrowSize = 14;
				ctx.moveTo(
					aimCurrent.current.x + Math.cos(angle) * arrowSize,
					aimCurrent.current.y + Math.sin(angle) * arrowSize
				);
				ctx.lineTo(
					aimCurrent.current.x + Math.cos(angle + 2.5) * arrowSize,
					aimCurrent.current.y + Math.sin(angle + 2.5) * arrowSize
				);
				ctx.lineTo(
					aimCurrent.current.x + Math.cos(angle - 2.5) * arrowSize,
					aimCurrent.current.y + Math.sin(angle - 2.5) * arrowSize
				);
				ctx.closePath();
				ctx.fill();
				ctx.shadowBlur = 0;
			}

			// Restore from screen shake transform
			ctx.restore();

			// Apply flash effect (on top of everything, no shake)
			if (flashIntensity.current > 0.01) {
				ctx.fillStyle = `rgba(255, 150, 50, ${flashIntensity.current * 0.6})`;
				ctx.fillRect(0, 0, dimensions.width, dimensions.height);
			}

			animationFrameRef.current = requestAnimationFrame(gameLoop);
		},
		[gameState, dimensions, highScore, score, isCircleReachable, spawnCircle, spawnEnemy, spawnSuperBoost]
	);

	// Handle touch/mouse input for aiming (one-shot mechanic)
	const handlePointerDown = useCallback(
		(e: React.PointerEvent<HTMLCanvasElement>) => {
			if (gameState !== "playing" || !canAim.current) return;

			// Prevent default touch behaviors (scrolling, zooming, etc.)
			e.preventDefault();

			const canvas = canvasRef.current;
			if (!canvas) return;
			const rect = canvas.getBoundingClientRect();

			// Support both mouse and touch events
			const x = (e.clientX - rect.left) * (dimensions.width / rect.width);
			const y = (e.clientY - rect.top) * (dimensions.height / rect.height);

			isAiming.current = true;
			aimStart.current = { x, y };
			aimCurrent.current = { x, y };

			// Visual touch feedback
			setTouchFeedback({ x, y });
		},
		[gameState, dimensions]
	);

	const handlePointerMove = useCallback(
		(e: React.PointerEvent<HTMLCanvasElement>) => {
			if (gameState !== "playing" || !isAiming.current) return;

			// Prevent default touch behaviors
			e.preventDefault();

			const canvas = canvasRef.current;
			if (!canvas) return;
			const rect = canvas.getBoundingClientRect();

			// Scale coordinates properly for touch
			aimCurrent.current = {
				x: (e.clientX - rect.left) * (dimensions.width / rect.width),
				y: (e.clientY - rect.top) * (dimensions.height / rect.height),
			};
		},
		[gameState, dimensions]
	);

	const handlePointerUp = useCallback((e: React.PointerEvent<HTMLCanvasElement>) => {
		if (gameState !== "playing" || !isAiming.current || !canAim.current) return;

		// Prevent default behaviors
		e.preventDefault();

		// Calculate launch velocity
		const dx = aimStart.current.x - aimCurrent.current.x;
		const dy = aimStart.current.y - aimCurrent.current.y;
		const distance = Math.sqrt(dx * dx + dy * dy);
		const clampedDistance = Math.min(distance, MAX_AIM_DISTANCE);
		const power = clampedDistance / MAX_AIM_DISTANCE;

		if (distance > 10) { // Minimum drag distance
			const angle = Math.atan2(dy, dx);
			playerVel.current.x = Math.cos(angle) * LAUNCH_POWER * power;
			playerVel.current.y = Math.sin(angle) * LAUNCH_POWER * power;

			// Lock aiming until next circle hit (one-shot mechanic)
			canAim.current = false;

			// Mark as launched and start fade out animation
			if (!hasLaunched.current) {
				hasLaunched.current = true;
			}
		}

		isAiming.current = false;
		setTouchFeedback(null);
	}, [gameState]);

	const startGame = () => {
		initGame();
		setGameState("playing");
	};

	// Handle window resize - 9:16 portrait aspect ratio
	useEffect(() => {
		const updateDimensions = () => {
			const container = containerRef.current;
			if (!container) return;

			// Calculate dimensions for 9:16 portrait format
			const maxWidth = Math.min(window.innerWidth, 500);
			const maxHeight = window.innerHeight;

			// Maintain 9:16 aspect ratio
			let width = maxWidth;
			let height = width / CANVAS_ASPECT_RATIO;

			if (height > maxHeight) {
				height = maxHeight;
				width = height * CANVAS_ASPECT_RATIO;
			}

			setDimensions({ width: Math.floor(width), height: Math.floor(height) });
		};

		updateDimensions();
		window.addEventListener("resize", updateDimensions);
		return () => window.removeEventListener("resize", updateDimensions);
	}, []);

	// Game loop effect
	useEffect(() => {
		if (gameState === "playing") {
			lastTimeRef.current = performance.now();
			animationFrameRef.current = requestAnimationFrame(gameLoop);
		}
		return () => {
			if (animationFrameRef.current) {
				cancelAnimationFrame(animationFrameRef.current);
			}
		};
	}, [gameState, gameLoop]);

	// Fade out tutorial when launched
	useEffect(() => {
		if (hasLaunched.current && tutorialOpacity > 0) {
			const fadeInterval = setInterval(() => {
				setTutorialOpacity(prev => {
					const newOpacity = Math.max(0, prev - 0.02);
					if (newOpacity <= 0) {
						clearInterval(fadeInterval);
					}
					return newOpacity;
				});
			}, 16); // ~60fps

			return () => clearInterval(fadeInterval);
		}
	}, [tutorialOpacity]);

	return (
		<div
			ref={containerRef}
			className="fixed inset-0 flex items-center justify-center bg-gradient-to-b from-slate-950 via-slate-900 to-slate-800"
		>
			<div className="relative">
				<canvas
					ref={canvasRef}
					width={dimensions.width}
					height={dimensions.height}
					onPointerDown={handlePointerDown}
					onPointerMove={handlePointerMove}
					onPointerUp={handlePointerUp}
					onPointerCancel={handlePointerUp}
					className="touch-none select-none shadow-2xl"
					style={{
						maxWidth: "100vw",
						maxHeight: "100vh",
						touchAction: "none",
						WebkitTouchCallout: "none",
						WebkitUserSelect: "none",
					}}
				/>

				{/* HUD */}
				{gameState === "playing" && (
					<>
						{/* Tutorial Overlay - Compact bottom version */}
						{!hasLaunched.current && tutorialOpacity > 0 && (
							<div
								className="absolute bottom-32 left-0 right-0 flex justify-center pointer-events-none"
								style={{ opacity: tutorialOpacity }}
							>
								<div className="bg-black/60 backdrop-blur-sm rounded-xl px-4 py-2 mx-4 border border-yellow-400/40 shadow-lg">
									<div className="flex items-center gap-3">
										{/* Compact hand gesture icon */}
										<div className="relative w-8 h-8 flex-shrink-0">
											<div className="absolute inset-0 flex items-center justify-center animate-pulse">
												<svg className="w-6 h-6 text-yellow-400" fill="none" stroke="currentColor" viewBox="0 0 24 24">
													<path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M19 14l-7 7m0 0l-7-7m7 7V3" />
												</svg>
											</div>
										</div>

										{/* Compact tutorial text */}
										<div className="flex-1">
											<p className="text-white text-sm font-semibold">
												Arraste para mirar e lançar
											</p>
										</div>
									</div>
								</div>
							</div>
						)}

						<div className="absolute top-4 left-4 right-4 flex justify-between items-start pointer-events-none">
							<div className="space-y-2">
								<div className="bg-black/60 backdrop-blur-sm px-4 py-2 rounded-lg">
									<div className="text-white text-2xl font-bold">{score}</div>
									<div className="text-white/60 text-xs">Pontos</div>
								</div>
								<div className="bg-black/60 backdrop-blur-sm px-4 py-2 rounded-lg flex items-center gap-2">
									<Coins className="w-4 h-4 text-yellow-400" />
									<div className="text-yellow-400 text-lg font-bold">{coins}</div>
								</div>
							</div>

							{consecutiveHits.current > 1 && (
								<div
									className={`backdrop-blur-sm px-3 py-1.5 rounded-lg shadow-lg border-2 ${
										consecutiveHits.current >= 10 ? "bg-purple-500/90 border-purple-300 animate-pulse" :
										consecutiveHits.current >= 5 ? "bg-orange-500/90 border-orange-300" :
										"bg-yellow-500/90 border-yellow-300"
									}`}
									style={{
										animation: consecutiveHits.current >= 5 ? "pulse 0.5s ease-in-out infinite" : undefined
									}}
								>
									<div className="text-white text-2xl font-black drop-shadow-lg">
										x{consecutiveHits.current}
									</div>
									<div className="text-white/95 text-xs font-bold">
										{consecutiveHits.current >= 10 ? "LENDÁRIO!" :
										 consecutiveHits.current >= 5 ? "INCRÍVEL!" :
										 "COMBO!"}
									</div>
								</div>
							)}
						</div>

						{/* Coins earned this game */}
						{totalCoinsEarned > 0 && (
							<div className="absolute top-36 left-4 bg-yellow-500/30 backdrop-blur-sm px-3 py-1 rounded-full border border-yellow-400/50 pointer-events-none">
								<div className="flex items-center gap-1">
									<Coins className="w-3 h-3 text-yellow-400" />
									<span className="text-yellow-400 text-xs font-bold">+{totalCoinsEarned}</span>
								</div>
							</div>
						)}
					</>
				)}

				{/* Touch feedback indicator */}
				{touchFeedback && (
					<div
						className="absolute w-12 h-12 rounded-full bg-white/30 border-2 border-white/60 pointer-events-none animate-ping"
						style={{
							left: `${(touchFeedback.x / dimensions.width) * 100}%`,
							top: `${(touchFeedback.y / dimensions.height) * 100}%`,
							transform: "translate(-50%, -50%)",
						}}
					/>
				)}


				{/* Menu */}
				{gameState === "menu" && (
					<div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 backdrop-blur-sm">
						<div className="text-center space-y-6 px-8">
							<div className="flex items-center justify-center gap-3 mb-8">
								<Target className="w-12 h-12 text-cyan-400" />
								<h1 className="text-5xl font-bold text-white">AirRush</h1>
							</div>
							<div className="flex flex-col items-center gap-3">
								<div className="flex items-center justify-center gap-2 text-yellow-400">
									<Trophy className="w-5 h-5" />
									<span className="text-xl font-semibold">Melhor: {highScore}</span>
								</div>
								<div className="flex items-center justify-center gap-2 bg-yellow-500/20 px-4 py-2 rounded-lg border border-yellow-400/30">
									<Coins className="w-5 h-5 text-yellow-400" />
									<span className="text-xl font-semibold text-yellow-400">{coins}</span>
								</div>
							</div>
							<div className="flex flex-col gap-3 mt-4">
								<Button
									size="lg"
									onClick={startGame}
									className="text-lg px-8 py-6 bg-lime-500 hover:bg-lime-400 text-black font-black shadow-lg shadow-lime-500/50 border-2 border-lime-300"
								>
									Iniciar Jogo
								</Button>
								<Button
									size="lg"
									onClick={() => setGameState("shop")}
									variant="outline"
									className="text-lg px-8 py-6 bg-purple-500/20 hover:bg-purple-500/30 border-purple-400/50 text-white"
								>
									<ShoppingBag className="w-5 h-5 mr-2" />
									Loja
								</Button>
							</div>
						</div>
					</div>
				)}

				{/* Shop */}
				{gameState === "shop" && (
					<div className="absolute inset-0 bg-black/70 backdrop-blur-sm overflow-y-auto">
						<div className="min-h-full flex flex-col items-center py-8 px-4">
							<div className="w-full max-w-md">
								<div className="flex items-center justify-between mb-6">
									<Button
										onClick={() => setGameState("menu")}
										variant="ghost"
										size="sm"
										className="text-white"
									>
										<ChevronLeft className="w-5 h-5 mr-1" />
										Voltar
									</Button>
									<div className="flex items-center gap-2 bg-yellow-500/20 px-4 py-2 rounded-lg border border-yellow-400/30">
										<Coins className="w-5 h-5 text-yellow-400" />
										<span className="text-xl font-bold text-yellow-400">{coins}</span>
									</div>
								</div>

								<h2 className="text-3xl font-bold text-white text-center mb-6">
									<ShoppingBag className="w-8 h-8 inline mr-2" />
									Loja de Skins
								</h2>

								<div className="grid grid-cols-2 gap-4">
									{AVAILABLE_SKINS.map((skin) => {
										const isUnlocked = unlockedSkins.includes(skin.id);
										const isEquipped = currentSkin === skin.id;
										const canAfford = coins >= skin.price;

										return (
											<div
												key={skin.id}
												className={`relative p-4 rounded-xl border-2 ${
													isEquipped
														? "bg-green-500/30 border-green-400"
														: isUnlocked
														? "bg-white/10 border-white/30"
														: "bg-black/40 border-white/20"
												}`}
											>
												{/* Skin Preview */}
												<div className="flex justify-center mb-3">
													<div
														className="w-16 h-16 rounded-lg flex items-center justify-center"
														style={{
															backgroundColor: skin.color,
															boxShadow: `0 0 20px ${skin.glowColor}`,
														}}
													>
														{isEquipped && (
															<div className="text-white text-2xl">✓</div>
														)}
													</div>
												</div>

												{/* Skin Name */}
												<h3 className="text-white text-sm font-bold text-center mb-2">
													{skin.name}
												</h3>

												{/* Action Button */}
												{isEquipped ? (
													<div className="bg-green-500/50 text-white text-xs font-bold py-2 px-3 rounded text-center">
														Equipado
													</div>
												) : isUnlocked ? (
													<Button
														onClick={() => {
															setCurrentSkin(skin.id);
															localStorage.setItem("airRushCurrentSkin", skin.id);
														}}
														size="sm"
														className="w-full text-xs"
													>
														Equipar
													</Button>
												) : (
													<Button
														onClick={() => {
															if (canAfford) {
																const newCoins = coins - skin.price;
																setCoins(newCoins);
																localStorage.setItem("airRushCoins", newCoins.toString());

																const newUnlocked = [...unlockedSkins, skin.id];
																setUnlockedSkins(newUnlocked);
																localStorage.setItem("airRushUnlockedSkins", JSON.stringify(newUnlocked));

																setCurrentSkin(skin.id);
																localStorage.setItem("airRushCurrentSkin", skin.id);
															}
														}}
														size="sm"
														disabled={!canAfford}
														className="w-full text-xs"
														variant={canAfford ? "default" : "secondary"}
													>
														<Coins className="w-3 h-3 mr-1" />
														{skin.price}
													</Button>
												)}
											</div>
										);
									})}
								</div>

								<div className="mt-8 bg-blue-500/20 border border-blue-400/30 rounded-lg p-4">
									<h3 className="text-white font-bold mb-2 flex items-center gap-2">
										<Coins className="w-4 h-4 text-yellow-400" />
										Como ganhar moedas:
									</h3>
									<ul className="text-white/80 text-sm space-y-1">
										<li>• Acerte círculos: 1 moeda</li>
										<li>• Construa combos para bônus de moedas!</li>
										<li>• Combos maiores = mais moedas por acerto</li>
									</ul>
								</div>
							</div>
						</div>
					</div>
				)}

				{/* Game Over */}
				{gameState === "dead" && (
					<div className="absolute inset-0 flex flex-col items-center justify-center bg-black/70 backdrop-blur-sm">
						<div className="text-center space-y-6 px-8">
							<h2 className="text-4xl font-bold text-white">Fim de Jogo!</h2>
							<div className="space-y-2">
								<div className="text-6xl font-bold text-cyan-400">{score}</div>
								<div className="text-white/60 text-lg">Pontuação Final</div>
							</div>
							{score > highScore && score > 0 && (
								<div className="bg-yellow-500/20 border border-yellow-500 rounded-lg px-6 py-3">
									<div className="flex items-center justify-center gap-2 text-yellow-400">
										<Trophy className="w-6 h-6" />
										<span className="text-xl font-bold">Novo Recorde!</span>
									</div>
								</div>
							)}
							<div className="space-y-2">
								<div className="flex items-center justify-center gap-2 text-white/60">
									<Trophy className="w-4 h-4" />
									<span>Melhor: {highScore}</span>
								</div>
								{totalCoinsEarned > 0 && (
									<div className="flex items-center justify-center gap-2 bg-yellow-500/20 px-4 py-2 rounded-lg border border-yellow-400/30">
										<Coins className="w-5 h-5 text-yellow-400" />
										<span className="text-yellow-400 font-bold">+{totalCoinsEarned} moedas ganhas!</span>
									</div>
								)}
							</div>
							<div className="flex flex-col gap-3">
								<Button
									size="lg"
									onClick={startGame}
									className="text-lg px-8 py-6 bg-lime-500 hover:bg-lime-400 text-black font-black shadow-lg shadow-lime-500/50 border-2 border-lime-300"
								>
									Jogar Novamente
								</Button>
								<Button
									size="lg"
									onClick={() => setGameState("shop")}
									variant="outline"
									className="text-lg px-8 py-6 bg-purple-500/20 hover:bg-purple-500/30 border-purple-400/50 text-white"
								>
									<ShoppingBag className="w-5 h-5 mr-2" />
									Visitar Loja
								</Button>
							</div>
						</div>
					</div>
				)}
			</div>
		</div>
	);
}
