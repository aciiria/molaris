interface MolarisLogoProps {
  className?: string
  title?: string
}

export function MolarisLogo({
  className,
  title = 'Molaris',
}: MolarisLogoProps) {
  return (
    <svg
      className={className}
      viewBox="0 0 64 64"
      role="img"
      aria-label={title}
      xmlns="http://www.w3.org/2000/svg"
    >
      <circle cx="32" cy="32" r="31" fill="#EFF6F0" />
      <path d="M32 4C42 11 42 21 32 29C22 21 22 11 32 4Z" fill="#A8C8AE" />
      <path d="M60 32C53 42 43 42 35 32C43 22 53 22 60 32Z" fill="#83B092" />
      <path d="M32 60C22 53 22 43 32 35C42 43 42 53 32 60Z" fill="#5E9B73" />
      <path d="M4 32C11 22 21 22 29 32C21 42 11 42 4 32Z" fill="#3C8159" />
      <path
        d="M23 25.5C19 23.8 16.8 27.1 18.7 32.2L23 43.1C24.3 46.5 27.4 46.1 28.7 42.8L32 35.1L35.3 42.8C36.6 46.1 39.7 46.5 41 43.1L45.3 32.2C47.2 27.1 45 23.8 41 25.5C37.8 26.9 35.9 27.7 32 24.7C28.1 27.7 26.2 26.9 23 25.5Z"
        fill="white"
        stroke="#347650"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  )
}
