// 静态头像 + 音量驱动的口型动画（纯 CSS/SVG）
interface Props {
  mouthOpen: number // 0~1，口型开合
  speaking: boolean // 是否正在说话（驱动呼吸动画）
}

function Avatar({ mouthOpen, speaking }: Props): JSX.Element {
  const mouthScale = 0.15 + mouthOpen * 0.85

  return (
    <div style={{ display: 'flex', justifyContent: 'center', alignItems: 'center' }}>
      <div
        style={{
          position: 'relative',
          width: 180,
          height: 180,
          animation: speaking ? 'avatar-breathe 2s ease-in-out infinite' : 'none'
        }}
      >
        {/* 后发 */}
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: '10%',
            transform: 'translateX(-50%)',
            width: 150,
            height: 165,
            background: '#4a3728',
            borderRadius: '50%'
          }}
        />
        {/* 脸 */}
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: '20%',
            transform: 'translateX(-50%)',
            width: 120,
            height: 130,
            background: '#ffe8d6',
            borderRadius: '50%'
          }}
        />
        {/* 刘海 */}
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: '8%',
            transform: 'translateX(-50%)',
            width: 128,
            height: 60,
            background: '#4a3728',
            borderRadius: '60px 60px 0 0'
          }}
        />
        {/* 眼睛 */}
        <div style={{ position: 'absolute', left: '50%', top: '44%', transform: 'translateX(-50%)', display: 'flex', gap: 34 }}>
          {[0, 1].map((i) => (
            <div
              key={i}
              style={{
                width: 14,
                height: 18,
                background: '#3b2a20',
                borderRadius: '50%',
                position: 'relative'
              }}
            >
              <div
                style={{
                  position: 'absolute',
                  top: 4,
                  left: 4,
                  width: 5,
                  height: 5,
                  background: '#fff',
                  borderRadius: '50%'
                }}
              />
            </div>
          ))}
        </div>
        {/* 腮红 */}
        {[-1, 1].map((i) => (
          <div
            key={i}
            style={{
              position: 'absolute',
              left: '50%',
              top: '58%',
              transform: `translateX(calc(-50% + ${i * 34}px))`,
              width: 22,
              height: 12,
              background: 'rgba(255,150,150,0.5)',
              borderRadius: '50%'
            }}
          />
        ))}
        {/* 嘴（音量驱动开合） */}
        <div
          style={{
            position: 'absolute',
            left: '50%',
            top: '64%',
            transform: `translateX(-50%) scaleY(${mouthScale})`,
            width: 28,
            height: 18,
            background: '#c0392b',
            borderRadius: '50%',
            transition: 'transform 0.08s ease'
          }}
        />
      </div>
      <style>{`
        @keyframes avatar-breathe {
          0%, 100% { transform: translateY(0); }
          50% { transform: translateY(-4px); }
        }
      `}</style>
    </div>
  )
}

export default Avatar
