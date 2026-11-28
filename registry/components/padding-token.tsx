'use client'

import { SquareSquare } from 'lucide-react'

import { BaseIconToken, type BaseIconTokenProps } from './icon-token'

type PaddingTokenProps = Omit<BaseIconTokenProps, 'icon'> & {
  icon?: BaseIconTokenProps['icon']
}

function PaddingToken({ icon: Icon = SquareSquare, ...props }: PaddingTokenProps) {
  return <BaseIconToken icon={Icon} {...props} />
}

export { PaddingToken, type PaddingTokenProps }
