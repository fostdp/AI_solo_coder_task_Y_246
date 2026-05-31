const ChariotAnimation = {
  STATES: {
    IDLE: 'idle',
    MOVING: 'moving',
    CHARGING: 'charging',
    IMPACT: 'impact',
    DAMAGED: 'damaged',
    DESTROYED: 'destroyed'
  },

  createStateMachine() {
    return {
      currentState: ChariotAnimation.STATES.IDLE,
      stateTimer: 0,
      stateFrame: 0,
      transitionLocked: false
    };
  },

  setState(machine, newState) {
    if (machine.transitionLocked) return false;
    if (machine.currentState === newState) return false;

    machine.currentState = newState;
    machine.stateTimer = 0;
    machine.stateFrame = 0;
    return true;
  },

  update(machine, chariot, gameState) {
    machine.stateTimer++;
    machine.stateFrame++;

    switch (machine.currentState) {
      case ChariotAnimation.STATES.IDLE:
        if (chariot.speed > 1 || Math.abs(chariot.vx) > 0.5) {
          ChariotAnimation.setState(machine, ChariotAnimation.STATES.MOVING);
        } else if (gameState.charging) {
          ChariotAnimation.setState(machine, ChariotAnimation.STATES.CHARGING);
        }
        break;

      case ChariotAnimation.STATES.MOVING:
        if (chariot.speed <= 1 && Math.abs(chariot.vx) <= 0.5) {
          ChariotAnimation.setState(machine, ChariotAnimation.STATES.IDLE);
        } else if (gameState.charging) {
          ChariotAnimation.setState(machine, ChariotAnimation.STATES.CHARGING);
        }
        break;

      case ChariotAnimation.STATES.CHARGING:
        if (!gameState.charging && machine.stateTimer > 30) {
          ChariotAnimation.setState(machine,
            chariot.speed > 1 ? ChariotAnimation.STATES.MOVING : ChariotAnimation.STATES.IDLE);
        }
        break;

      case ChariotAnimation.STATES.IMPACT:
        if (machine.stateTimer > 15) {
          if (chariot.hp <= 0) {
            ChariotAnimation.setState(machine, ChariotAnimation.STATES.DESTROYED);
          } else {
            ChariotAnimation.setState(machine,
              chariot.speed > 1 ? ChariotAnimation.STATES.MOVING : ChariotAnimation.STATES.IDLE);
          }
        }
        break;

      case ChariotAnimation.STATES.DAMAGED:
        if (machine.stateTimer > 45) {
          ChariotAnimation.setState(machine,
            chariot.speed > 1 ? ChariotAnimation.STATES.MOVING : ChariotAnimation.STATES.IDLE);
        }
        break;

      case ChariotAnimation.STATES.DESTROYED:
        machine.transitionLocked = true;
        break;
    }
  },

  getAnimationFrame(chariot, machine) {
    return {
      state: machine.currentState,
      frame: machine.stateFrame,
      timer: machine.stateTimer,
      shake: ChariotAnimation._getShake(machine),
      glow: ChariotAnimation._getGlow(machine, chariot),
      dust: ChariotAnimation._shouldEmitDust(machine, chariot),
      speedLines: ChariotAnimation._shouldDrawSpeedLines(machine, chariot)
    };
  },

  _getShake(machine) {
    if (machine.currentState === ChariotAnimation.STATES.IMPACT) {
      const intensity = 1 - machine.stateTimer / 15;
      return {
        x: (Math.random() - 0.5) * 8 * intensity,
        y: (Math.random() - 0.5) * 8 * intensity
      };
    }
    if (machine.currentState === ChariotAnimation.STATES.DAMAGED) {
      const intensity = 1 - machine.stateTimer / 45;
      return {
        x: (Math.random() - 0.5) * 3 * intensity,
        y: (Math.random() - 0.5) * 3 * intensity
      };
    }
    if (machine.currentState === ChariotAnimation.STATES.CHARGING) {
      return {
        x: (Math.random() - 0.5) * 1.5,
        y: (Math.random() - 0.5) * 1.5
      };
    }
    return { x: 0, y: 0 };
  },

  _getGlow(machine, chariot) {
    if (machine.currentState === ChariotAnimation.STATES.CHARGING) {
      const pulse = Math.sin(machine.stateFrame * 0.3) * 0.3 + 0.7;
      return { color: 'rgba(255, 150, 0, 0.6)', intensity: pulse * 0.6 };
    }
    if (machine.currentState === ChariotAnimation.STATES.IMPACT) {
      const intensity = 1 - machine.stateTimer / 15;
      return { color: 'rgba(255, 220, 0, 0.8)', intensity: intensity };
    }
    if (machine.currentState === ChariotAnimation.STATES.DAMAGED) {
      const pulse = Math.sin(machine.stateFrame * 0.5) * 0.3 + 0.5;
      return { color: 'rgba(255, 50, 50, 0.5)', intensity: pulse * 0.4 };
    }
    if (chariot.invincible > 0 && Math.floor(chariot.invincible / 3) % 2 === 0) {
      return { color: 'rgba(255, 255, 255, 0.4)', intensity: 0.4 };
    }
    return null;
  },

  _shouldEmitDust(machine, chariot) {
    if (machine.currentState === ChariotAnimation.STATES.CHARGING) return 'heavy';
    if (machine.currentState === ChariotAnimation.STATES.MOVING && chariot.speed > 5) return 'normal';
    if (machine.currentState === ChariotAnimation.STATES.IMPACT) return 'burst';
    return null;
  },

  _shouldDrawSpeedLines(machine, chariot) {
    if (machine.currentState === ChariotAnimation.STATES.CHARGING) return 8;
    if (chariot.speed > 8) return Math.floor(chariot.speed - 5);
    return 0;
  }
};

if (typeof window !== 'undefined') {
  window.ChariotAnimation = ChariotAnimation;
} else if (typeof module !== 'undefined' && module.exports) {
  module.exports = ChariotAnimation;
}
