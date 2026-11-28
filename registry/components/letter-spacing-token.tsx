'use client'

import { MoveHorizontal } from 'lucide-react'

import { BaseIconToken, type BaseIconTokenProps } from './icon-token'

type LetterSpacingTokenProps = Omit<BaseIconTokenProps, 'icon'> & {
  icon?: BaseIconTokenProps['icon']
}

function LetterSpacingToken({ icon: Icon = MoveHorizontal, ...props }: LetterSpacingTokenProps) {
  return <BaseIconToken icon={Icon} {...props} />
}

export { LetterSpacingToken, type LetterSpacingTokenProps }
