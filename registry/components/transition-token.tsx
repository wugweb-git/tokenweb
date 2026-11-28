'use client'

import { ArrowRightLeft } from 'lucide-react'

import { BaseIconToken, type BaseIconTokenProps } from './icon-token'

type TransitionTokenProps = Omit<BaseIconTokenProps, 'icon'> & {
  icon?: BaseIconTokenProps['icon']
}

function TransitionToken({ icon: Icon = ArrowRightLeft, ...props }: TransitionTokenProps) {
  return <BaseIconToken icon={Icon} {...props} />
}

export { TransitionToken, type TransitionTokenProps }
